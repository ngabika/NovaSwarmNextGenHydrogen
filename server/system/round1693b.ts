// NovaSwarm integrációs csomag B (round1693b): LiteLLM 341 funkció +
// függelékek SAJÁT implementációja. Forrás-leltár:
// projekt-funkcioleltar-20261227/litellm.md (LiteLLM 1.116.0 statikus
// leltára). Ez a fájl nem tartalmaz LiteLLM-kódot: a regiszter a leltár
// tételeit sorolja fel magyarul, a motorok (provider-router, budget-őr,
// rate-limit, cache, guardrail, retry, load-balancing, alias, költség,
// health-check, observability) eredeti, determinisztikus TypeScript
// implementációk. Őszinte státuszok:
// - "implemented": a motor ebben a fájlban teljesen működik.
// - "implemented-core": a maglogika/regiszter/validálás kész, az élő
//   provider-hívás vagy gateway-bekötés a szülő integrációs lépése
//   (kulcs/jóváhagyás kell hozzá).
// - "prepared-gated": előkészítve, de külső fiók/telepítés/UI/jóváhagyás
//   kapuja mögött van.
// - "needs-data": külső adatra (katalógus, licenc, fiók) van szükség,
//   ami ebben a repóban nincs meg — nem hamisítunk adatot.
import { createHash } from "node:crypto";

/* ------------------------------------------------------------ */
/* Típusok                                                       */
/* ------------------------------------------------------------ */

export type LitellmFeatureStatus =
  | "implemented"
  | "implemented-core"
  | "prepared-gated"
  | "needs-data";

export type LitellmFeatureKind = "mcp" | "skill";

export interface LitellmFeature {
  id: number;
  nameHu: string;
  group: string;
  kind: LitellmFeatureKind;
  status: LitellmFeatureStatus;
  descriptionHu: string;
}

export type ProviderCategory =
  | "cloud" | "local" | "search" | "sandbox" | "vector"
  | "audio" | "image" | "agent" | "gateway" | "other";

export interface LitellmProvider {
  name: string;
  /** Ismert OpenAI-kompatibilis felület jelölése. false = nincs
   *  jelölve (nem bizonyított hiány, csak nem ismert/jelölt). */
  openAiCompatible: boolean;
  category: ProviderCategory;
}

/* ------------------------------------------------------------ */
/* Közös segédek                                                 */
/* ------------------------------------------------------------ */

/** Magyar ékezet- és írásjel-normalizálás parancsfelismeréshez. */
export function normalizeHu1693b(text: string): string {
  return String(text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function sha256Hex(s: string): string {
  return createHash("sha256").update(s, "utf8").digest("hex");
}

/** Determinisztikus PRNG (mulberry32) magból — tesztelhető véletlen. */
export function seededRandom1693b(seed: number): () => number {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp01(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return Math.min(1, Math.max(0, x));
}

/** Stabil JSON: kulcsok rendezve, undefined kihagyva. */
export function stableStringify1693b(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) {
    return "[" + value.map(stableStringify1693b).join(",") + "]";
  }
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec).filter((k) => rec[k] !== undefined).sort();
  return "{" + keys.map((k) =>
    JSON.stringify(k) + ":" + stableStringify1693b(rec[k])).join(",") + "}";
}

/* ------------------------------------------------------------ */
/* 1) Funkcióregiszter — mind a 341 leltártétel                  */
/* ------------------------------------------------------------ */

export const LITELLM_FEATURES: LitellmFeature[] = [
  {"id": 1, "nameHu": "OpenAI-formátumú egységes hívás", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Sok provider egy OpenAI-kompatibilis felületen hívható SDK-ból és gatewayen át."},
  {"id": 2, "nameHu": "Chat completion szinkron", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "completion() szöveges/chat válasz."},
  {"id": 3, "nameHu": "Chat completion aszinkron", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "acompletion() async változat."},
  {"id": 4, "nameHu": "Streaming válasz", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Tokenenkénti/streamelt chat- és egyéb válaszok kezelése."},
  {"id": 5, "nameHu": "Text completion", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Legacy text-completion API szinkron/async."},
  {"id": 6, "nameHu": "Responses API", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "OpenAI Responses formátum, háttér- és polling-kezeléssel."},
  {"id": 7, "nameHu": "Anthropic Messages API", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "/messages és Anthropic-formátum fordítás."},
  {"id": 8, "nameHu": "Google generateContent / GenAI", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Gemini/Vertex natív formátumok és Interactions."},
  {"id": 9, "nameHu": "Embeddings", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Szövegbeágyazás szinkron/async, több providerrel."},
  {"id": 10, "nameHu": "Rerank", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Dokumentum-újrarangsorolás."},
  {"id": 11, "nameHu": "Moderation", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Tartalommoderálás provider-API-kon át."},
  {"id": 12, "nameHu": "Kép-generálás", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "image_generation modellek és endpointok."},
  {"id": 13, "nameHu": "Kép-szerkesztés", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "image_edit mód a modellkatalógusban/endpointokon."},
  {"id": 14, "nameHu": "Audió átírás (STT)", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "transcription, többek közt Deepgram/Whisper/Chirp/Riva irányok."},
  {"id": 15, "nameHu": "Beszédszintézis (TTS)", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "speech endpoint, Polly/ElevenLabs stb."},
  {"id": 16, "nameHu": "Realtime / élő hang", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "WebSocket realtime, fordítás, live session."},
  {"id": 17, "nameHu": "Videó-generálás", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "video_generation modellek, polling."},
  {"id": 18, "nameHu": "OCR", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Dokumentum/kép OCR endpoint."},
  {"id": 19, "nameHu": "Webkeresés", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "search endpoint és search providerek."},
  {"id": 20, "nameHu": "Batch API", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Kötegelt kérések létrehozása/lekérése/törlése."},
  {"id": 21, "nameHu": "Files API", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Fájlfeltöltés/lista/letöltés provider- és managed fájlokhoz."},
  {"id": 22, "nameHu": "Fine-tuning", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Finetune jobok proxy endpointokkal."},
  {"id": 23, "nameHu": "Evals", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "OpenAI evals kompatibilis endpointok."},
  {"id": 24, "nameHu": "Containers / code interpreter", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "OpenAI containers és sandbox code-interpreter interception."},
  {"id": 25, "nameHu": "Vector stores", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Vector store CRUD és keresés, fájlcsatolás."},
  {"id": 26, "nameHu": "Tool / function calling", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Eszközhívások fordítása providerek közt, tool loop."},
  {"id": 27, "nameHu": "Structured output", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "JSON/schema válaszformátum-kezelés, paraméter-eldobás/fordítás."},
  {"id": 28, "nameHu": "Reasoning/thinking paraméterek", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Reasoning effort és thinking budget leképezése."},
  {"id": 29, "nameHu": "Prompt template-ek", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Provider-specifikus prompt-formázás, tokenizerrel."},
  {"id": 30, "nameHu": "Token-számlálás", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented", "descriptionHu": "count_tokens, tiktoken/HF tokenizer, provider token counter."},
  {"id": 31, "nameHu": "Költségszámítás", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented", "descriptionHu": "Modellárak alapján completion/embedding stb. költség."},
  {"id": 32, "nameHu": "Egységes hibakezelés", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented", "descriptionHu": "Providerhibák OpenAI-szerű kivételekké alakítása, retry-after."},
  {"id": 33, "nameHu": "Timeout és retry SDK-szinten", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented", "descriptionHu": "Kérés-timeout, újrapróbálás backoffal."},
  {"id": 34, "nameHu": "Mock válaszok", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented", "descriptionHu": "mock_response / mock transport teszteléshez."},
  {"id": 35, "nameHu": "Custom LLM / provider plugin", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Saját provider regisztrálása plugin-felületen."},
  {"id": 36, "nameHu": "Lazy importok", "group": "Alap, Python SDK és egységes LLM API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Nehéz modulok igény szerinti betöltése, gyorsabb import."},
  {"id": 37, "nameHu": "205 LlmProviders enum-érték", "group": "Modellek és provider-réteg", "kind": "mcp", "status": "implemented", "descriptionHu": "A hivatalos provider-azonosítók teljes listája a függelékben."},
  {"id": 38, "nameHu": "165 provider-könyvtár", "group": "Modellek és provider-réteg", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Külön implementációs mappa a legtöbb providerhez."},
  {"id": 39, "nameHu": "7919 modellkatalógus-bejegyzés", "group": "Modellek és provider-réteg", "kind": "mcp", "status": "needs-data", "descriptionHu": "Ár, context window, mód és képességek JSON-katalógusban (sample_spec-szel együtt)."},
  {"id": 40, "nameHu": "175 árkatalógus-providercímke", "group": "Modellek és provider-réteg", "kind": "mcp", "status": "needs-data", "descriptionHu": "A katalógus litellm_provider mezőinek száma, aliasokkal/variánsokkal."},
  {"id": 41, "nameHu": "Modellmódok", "group": "Modellek és provider-réteg", "kind": "mcp", "status": "implemented-core", "descriptionHu": "chat, embedding, image/video, audio, realtime, rerank, OCR, search, decisions stb."},
  {"id": 42, "nameHu": "Provider-endpoint mátrix", "group": "Modellek és provider-réteg", "kind": "mcp", "status": "needs-data", "descriptionHu": "Melyik provider melyik endpointot támogatja, gépi JSON-ban."},
  {"id": 43, "nameHu": "Ismert modell-listák providerenként", "group": "Modellek és provider-réteg", "kind": "mcp", "status": "implemented-core", "descriptionHu": "openai_models, anthropic_models stb. dinamikus nyilvántartás."},
  {"id": 44, "nameHu": "Modellalias / latest alias", "group": "Modellek és provider-réteg", "kind": "mcp", "status": "implemented", "descriptionHu": "Legfrissebb modellalias feloldása és figyelmeztetés."},
  {"id": 45, "nameHu": "OpenAI-like providerek", "group": "Modellek és provider-réteg", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Bármely OpenAI-kompatibilis végpont bekötése."},
  {"id": 46, "nameHu": "Helyi modellek", "group": "Modellek és provider-réteg", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Ollama, LM Studio, vLLM, llamafile, Docker Model Runner, Lemonade stb."},
  {"id": 47, "nameHu": "Felhő hyperscalerek", "group": "Modellek és provider-réteg", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Bedrock, Vertex AI, Azure/Azure AI, OCI, watsonx, SAP, Snowflake, Databricks."},
  {"id": 48, "nameHu": "Bedrock variánsok", "group": "Modellek és provider-réteg", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Converse, Mantle, Nova, partner-modellek, guardrails."},
  {"id": 49, "nameHu": "Vertex partner-modellek", "group": "Modellek és provider-réteg", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Anthropic/Mistral/Llama stb. Vertexen át."},
  {"id": 50, "nameHu": "Előfizetéses fiókok", "group": "Modellek és provider-réteg", "kind": "mcp", "status": "needs-data", "descriptionHu": "ChatGPT/Claude Code/Codex/Copilot előfizetéses hozzáférés kezelése."},
  {"id": 51, "nameHu": "Agent-CLI providerek", "group": "Modellek és provider-réteg", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Claude Code, Codex, OpenCode, pi, Deep Agents futtatása modelleken."},
  {"id": 52, "nameHu": "Search providerek (25)", "group": "Modellek és provider-réteg", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Perplexity, Tavily, Exa, Brave, Firecrawl stb. teljes lista függelékben."},
  {"id": 53, "nameHu": "Sandbox providerek (2)", "group": "Modellek és provider-réteg", "kind": "mcp", "status": "implemented-core", "descriptionHu": "e2b és opensandbox kód-futtató sandboxhoz."},
  {"id": 54, "nameHu": "Vector-DB providerek", "group": "Modellek és provider-réteg", "kind": "mcp", "status": "implemented-core", "descriptionHu": "pg_vector, S3 Vectors, Milvus, MongoDB, OpenSearch, Valkey."},
  {"id": 55, "nameHu": "Pass-through providerek", "group": "Modellek és provider-réteg", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Natív provider-API változatlan továbbítása naplózással."},
  {"id": 56, "nameHu": "Deprecated providerek", "group": "Modellek és provider-réteg", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Elavult providerek külön gyűjtve, migrációs úttal."},
  {"id": 57, "nameHu": "Provider auth-variánsok", "group": "Modellek és provider-réteg", "kind": "mcp", "status": "implemented-core", "descriptionHu": "API-kulcs, OAuth, IAM, service account, mTLS jellegű hitelesítések providerenként."},
  {"id": 58, "nameHu": "Ár-/context-frissítés", "group": "Modellek és provider-réteg", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Katalógus backup és futásidejű ismert-modell regisztráció."},
  {"id": 59, "nameHu": "Router osztály", "group": "Router, load balancing és megbízhatóság", "kind": "mcp", "status": "implemented", "descriptionHu": "Több deployment egy modellnév mögött, SDK-ban és proxyban."},
  {"id": 60, "nameHu": "Simple shuffle LB", "group": "Router, load balancing és megbízhatóság", "kind": "mcp", "status": "implemented", "descriptionHu": "Véletlen/súlyozott elosztás deploymentek közt."},
  {"id": 61, "nameHu": "Least-busy routing", "group": "Router, load balancing és megbízhatóság", "kind": "mcp", "status": "implemented", "descriptionHu": "Legkevésbé terhelt deployment választása."},
  {"id": 62, "nameHu": "Lowest latency routing", "group": "Router, load balancing és megbízhatóság", "kind": "mcp", "status": "implemented", "descriptionHu": "Mért késleltetés alapján választ."},
  {"id": 63, "nameHu": "Lowest cost routing", "group": "Router, load balancing és megbízhatóság", "kind": "mcp", "status": "implemented", "descriptionHu": "Legolcsóbb deployment választása."},
  {"id": 64, "nameHu": "TPM/RPM-alapú routing", "group": "Router, load balancing és megbízhatóság", "kind": "mcp", "status": "implemented", "descriptionHu": "Token/perc és kérés/perc korlátok szerint (v1 és v2)."},
  {"id": 65, "nameHu": "Tag-alapú routing", "group": "Router, load balancing és megbízhatóság", "kind": "mcp", "status": "implemented", "descriptionHu": "Címkék szerinti deployment-szűrés."},
  {"id": 66, "nameHu": "Auto router", "group": "Router, load balancing és megbízhatóság", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Prompt alapján automatikus modellválasztás, baseline-összehasonlítással."},
  {"id": 67, "nameHu": "Adaptive router", "group": "Router, load balancing és megbízhatóság", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Bandit/classifier alapú tanuló útválasztás jelekből."},
  {"id": 68, "nameHu": "Complexity router", "group": "Router, load balancing és megbízhatóság", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Feladat-komplexitás és képesség alapján tier-választás, compactionnel."},
  {"id": 69, "nameHu": "Quality router", "group": "Router, load balancing és megbízhatóság", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Minőségi szempontú modellválasztás."},
  {"id": 70, "nameHu": "Switchyard router", "group": "Router, load balancing és megbízhatóság", "kind": "mcp", "status": "implemented-core", "descriptionHu": "NeMo Switchyard integráció (opcionális extra)."},
  {"id": 71, "nameHu": "Semantic router", "group": "Router, load balancing és megbízhatóság", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Embedding-alapú útválasztás opcionális extrával."},
  {"id": 72, "nameHu": "LAR1 routing", "group": "Router, load balancing és megbízhatóság", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Külön routing-stratégia implementáció."},
  {"id": 73, "nameHu": "Fallback láncok", "group": "Router, load balancing és megbízhatóság", "kind": "mcp", "status": "implemented", "descriptionHu": "Hiba esetén tartalék modell/deployment, fallback budgettel."},
  {"id": 74, "nameHu": "Retry backoffal", "group": "Router, load balancing és megbízhatóság", "kind": "mcp", "status": "implemented", "descriptionHu": "Újrapróbálás deploymentenként, hibatípus szerint."},
  {"id": 75, "nameHu": "Cooldown / circuit breaker jelleg", "group": "Router, load balancing és megbízhatóság", "kind": "mcp", "status": "implemented", "descriptionHu": "Hibás deployment ideiglenes kizárása."},
  {"id": 76, "nameHu": "Health check deploymentekre", "group": "Router, load balancing és megbízhatóság", "kind": "mcp", "status": "implemented", "descriptionHu": "Aktív/passzív egészségellenőrzés, háttérben is."},
  {"id": 77, "nameHu": "Súlyok és prioritás", "group": "Router, load balancing és megbízhatóság", "kind": "mcp", "status": "implemented", "descriptionHu": "Deployment-súly, route-prioritás, priority class share."},
  {"id": 78, "nameHu": "Model group / alias", "group": "Router, load balancing és megbízhatóság", "kind": "mcp", "status": "implemented", "descriptionHu": "Több deployment egy publikus modellnévvel, access groupokkal."},
  {"id": 79, "nameHu": "Költségvetés-alapú routing-korlát", "group": "Router, load balancing és megbízhatóság", "kind": "mcp", "status": "implemented", "descriptionHu": "Budget limiter a routerben."},
  {"id": 80, "nameHu": "Savings baseline", "group": "Router, load balancing és megbízhatóság", "kind": "mcp", "status": "implemented", "descriptionHu": "Megtakarítás mérése baseline modellhez képest."},
  {"id": 81, "nameHu": "Session affinity", "group": "Router, load balancing és megbízhatóság", "kind": "mcp", "status": "implemented", "descriptionHu": "Munkamenethez kötött deployment/cache-affinitás."},
  {"id": 82, "nameHu": "Queue / párhuzamosság-korlát", "group": "Router, load balancing és megbízhatóság", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Sorba állítás és parallel request limiter v3."},
  {"id": 83, "nameHu": "Rust router", "group": "Router, load balancing és megbízhatóság", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Nagy teljesítményű Rust útválasztó mag és bridge."},
  {"id": 84, "nameHu": "FastAPI proxy szerver", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Önálló gateway szolgáltatás, uvicorn/gunicorn/granian futtatással."},
  {"id": 85, "nameHu": "1115 route-dekorátor bejegyzés", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Statikusan talált method+path+forrásfájl kombinációk, aliasokkal együtt; teljes lista függelékben."},
  {"id": 86, "nameHu": "/v1 OpenAI-kompatibilis felület", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Chat, responses, embeddings, images, audio, files, batches stb. /v1 alatt is."},
  {"id": 87, "nameHu": "Anthropic gateway endpointok", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Claude-kompatibilis /v1/messages és kapcsolódó útvonalak."},
  {"id": 88, "nameHu": "Google/Vertex gateway endpointok", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Gemini/Vertex formátumú kérések fogadása."},
  {"id": 89, "nameHu": "Pass-through endpointok", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Provider natív API-k proxizása (OpenAI, Anthropic, Vertex, Deepgram stb.)."},
  {"id": 90, "nameHu": "Realtime WebSocket gateway", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "/realtime, /v1/realtime, live sessions, fordítás."},
  {"id": 91, "nameHu": "A2A gateway", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Agent-to-Agent protokoll endpointok és agent discovery."},
  {"id": 92, "nameHu": "MCP gateway", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "MCP szerverek aggregálása, toolhívás LLM-ek felé."},
  {"id": 93, "nameHu": "Admin MCP", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Adminisztrációs MCP felület."},
  {"id": 94, "nameHu": "Discovery endpointok", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Modellek/szolgáltatások felderítése, .well-known útvonalak."},
  {"id": 95, "nameHu": "Public endpointok", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Hitelesítés nélküli publikus információk (model hub stb.)."},
  {"id": 96, "nameHu": "Health endpointok", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Liveness/readiness, modell-health, DB/Redis állapot."},
  {"id": 97, "nameHu": "Swagger / Scalar API-doksi", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Interaktív OpenAPI felületek."},
  {"id": 98, "nameHu": "Plugin route-ok", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Külső pluginok saját HTTP útvonalai."},
  {"id": 99, "nameHu": "Control plane", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Vezérlősík külön deployment-módban, fleet kezelés."},
  {"id": 100, "nameHu": "Data plane / fleet", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Több gateway-példány kulcs/modell/team szinkronja."},
  {"id": 101, "nameHu": "Lambda / serverless mód", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "AWS Lambda handler (Mangum)."},
  {"id": 102, "nameHu": "Middleware réteg", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Auth, logging, rate limit, CORS jellegű köztes rétegek."},
  {"id": 103, "nameHu": "Kérés-előfeldolgozás", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Metadata, tags, guardrail, cache, költség közös pipeline."},
  {"id": 104, "nameHu": "Válasz-polling", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Háttér-responses/batch állapot lekérdezése és elszámolása."},
  {"id": 105, "nameHu": "Chat store / conversations", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Gateway-oldali beszélgetés-tárolás UI-hoz."},
  {"id": 106, "nameHu": "Artifacts API", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Artifact létrehozás/megosztás/komment, explore felület."},
  {"id": 107, "nameHu": "Memory API", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Kulcs-érték memória endpointok agenteknek."},
  {"id": 108, "nameHu": "Workflows API", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Workflow futások, események, üzenetek."},
  {"id": 109, "nameHu": "ROI calculator", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Költség/megtakarítás kalkulátor identity mappinggel."},
  {"id": 110, "nameHu": "Compliance endpointok", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Megfelelőségi ellenőrzések és jelentések."},
  {"id": 111, "nameHu": "Analytics endpointok", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Használati analitika API."},
  {"id": 112, "nameHu": "Alerting endpointok", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Riasztási szabályok API-n át."},
  {"id": 113, "nameHu": "Credential endpointok", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Provider-hitelesítő adatok CRUD titkosítva."},
  {"id": 114, "nameHu": "Shutdown / graceful stop", "group": "Proxy / AI Gateway API", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Szabályos leállás, worker heartbeat."},
  {"id": 115, "nameHu": "Master key", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Admin hozzáférés master kulccsal, boot-ellenőrzéssel."},
  {"id": 116, "nameHu": "Virtual API kulcsok", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Kulcs-generálás, hash-elt tárolás, lejárat, alias."},
  {"id": 117, "nameHu": "Kulcs-modellek és engedélyek", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Kulcsonként engedélyezett modellek/access groupok."},
  {"id": 118, "nameHu": "Kulcs budget és rate limit", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented", "descriptionHu": "Max budget, TPM/RPM, párhuzamosság kulcsonként."},
  {"id": 119, "nameHu": "Felhasználók (internal users)", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented-core", "descriptionHu": "User CRUD, szerepkörök, meghívó linkek."},
  {"id": 120, "nameHu": "Teamek", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Team CRUD, tagság, team budget és modellek."},
  {"id": 121, "nameHu": "Szervezetek", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Organization és membership, org budget."},
  {"id": 122, "nameHu": "Projektek", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Project szintű csoportosítás és budget."},
  {"id": 123, "nameHu": "End users / customers", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Végfelhasználó és customer hierarchy, app-groupok."},
  {"id": 124, "nameHu": "Access groupok", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Modellek/kulcsok hozzáférési csoportjai, szabályokkal."},
  {"id": 125, "nameHu": "Szerepkörök és RBAC", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Role, role assignment, object permission, Casbin."},
  {"id": 126, "nameHu": "SSO (OIDC/OAuth2)", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Google/Microsoft/generic SSO UI- és API-bejelentkezéshez."},
  {"id": 127, "nameHu": "SAML SSO", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "needs-data", "descriptionHu": "Opcionális SAML extra admin UI-hoz."},
  {"id": 128, "nameHu": "SCIM provisioning", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Felhasználó-szinkron SCIM endpointokkal (Groups/Users)."},
  {"id": 129, "nameHu": "JWT auth és key mapping", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented-core", "descriptionHu": "JWT ellenőrzés, claim-alapú kulcsleképezés, auto-register."},
  {"id": 130, "nameHu": "LDAP", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "needs-data", "descriptionHu": "LDAP hitelesítés ldap3-mal."},
  {"id": 131, "nameHu": "Custom auth hook", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Saját hitelesítési logika beillesztése."},
  {"id": 132, "nameHu": "OAuth2 proxy hook", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Fordított proxy mögötti hitelesítés."},
  {"id": 133, "nameHu": "IP allowlist / network szabályok", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented-core", "descriptionHu": "IP-alapú korlátozás és trusted proxy kezelés."},
  {"id": 134, "nameHu": "DPoP", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Proof-of-possession tokenvédelem."},
  {"id": 135, "nameHu": "Impersonation", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Admin általi felhasználó-megszemélyesítés (auditálva)."},
  {"id": 136, "nameHu": "Jelszó-policy és login throttle", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Jelszószabályok, bejelentkezési rate limit."},
  {"id": 137, "nameHu": "Budget ablakok", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented", "descriptionHu": "Napi/heti/havi budget reset és ablakos költés."},
  {"id": 138, "nameHu": "Budget riasztás és webhook", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Küszöbnél email/webhook, customer budget webhook."},
  {"id": 139, "nameHu": "Spend tracking", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented", "descriptionHu": "Kulcs/user/team/org/tag/agent napi és összes költés."},
  {"id": 140, "nameHu": "Tag-ek és költségcímkék", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Request tagek, tag budget és analitika."},
  {"id": 141, "nameHu": "Kulcs-rotáció / migráció", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Kulcsok és credentialök migrálása gatewayek közt."},
  {"id": 142, "nameHu": "Törölt kulcs/team nyilvántartás", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Soft-delete audit célra."},
  {"id": 143, "nameHu": "Audit log", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Admin műveletek naplózása DB-ben."},
  {"id": 144, "nameHu": "Invitation linkek", "group": "Auth, kulcsok, felhasználók, teamek és budget", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Meghívók lejárattal."},
  {"id": 145, "nameHu": "Guardrail pipeline", "group": "Guardrails, policy és tartalombiztonság", "kind": "mcp", "status": "implemented", "descriptionHu": "Pre-call, during-call, post-call és logging-only guardrailek."},
  {"id": 146, "nameHu": "62 guardrail hook mappa/modul", "group": "Guardrails, policy és tartalombiztonság", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Teljes lista függelékben (Lakera, Presidio, Bedrock, Azure, Model Armor stb.)."},
  {"id": 147, "nameHu": "Beépített content filter", "group": "Guardrails, policy és tartalombiztonság", "kind": "mcp", "status": "implemented", "descriptionHu": "Kategória-YAML-ok: gyűlölet, erőszak, önkárosítás, diszkrimináció stb."},
  {"id": 148, "nameHu": "Policy template-ek", "group": "Guardrails, policy és tartalombiztonság", "kind": "mcp", "status": "implemented-core", "descriptionHu": "EU AI Act, prompt injection, SQL injection, SG MAS sablonok."},
  {"id": 149, "nameHu": "Policy engine", "group": "Guardrails, policy és tartalombiztonság", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Policy CRUD, attachment, státusz, metrikák."},
  {"id": 150, "nameHu": "PII maszkolás (Presidio)", "group": "Guardrails, policy és tartalombiztonság", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Személyes adatok felismerése/maszkolása ad-hoc recognizerrel."},
  {"id": 151, "nameHu": "Prompt injection védelem", "group": "Guardrails, policy és tartalombiztonság", "kind": "mcp", "status": "implemented", "descriptionHu": "Injection/jailbreak/SQL/system-prompt szivárgás minták és similarity."},
  {"id": 152, "nameHu": "Secret detection", "group": "Guardrails, policy és tartalombiztonság", "kind": "mcp", "status": "implemented", "descriptionHu": "API-kulcs és titok-minták felismerése kérésben/válaszban."},
  {"id": 153, "nameHu": "LLM-as-a-judge guardrail", "group": "Guardrails, policy és tartalombiztonság", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Modell alapú elbírálás guardrailként."},
  {"id": 154, "nameHu": "Tool permission / policy", "group": "Guardrails, policy és tartalombiztonság", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Eszközhívás engedélyezés, MCP tool policy."},
  {"id": 155, "nameHu": "Code execution blokkolás", "group": "Guardrails, policy és tartalombiztonság", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Kód-futtatás tiltása guardraillal."},
  {"id": 156, "nameHu": "Kép-szkennelés endpoint", "group": "Guardrails, policy és tartalombiztonság", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Képes tartalom guardrail-ellenőrzése."},
  {"id": 157, "nameHu": "Sensitive data routing", "group": "Guardrails, policy és tartalombiztonság", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Érzékeny adat esetén más modellre irányítás."},
  {"id": 158, "nameHu": "Custom guardrail kód", "group": "Guardrails, policy és tartalombiztonság", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Saját Python guardrail RestrictedPython sandboxban."},
  {"id": 159, "nameHu": "Generic guardrail API", "group": "Guardrails, policy és tartalombiztonság", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Külső HTTP guardrail szolgáltatás bekötése."},
  {"id": 160, "nameHu": "Guardrail metrikák", "group": "Guardrails, policy és tartalombiztonság", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Napi guardrail használat és egységköltség."},
  {"id": 161, "nameHu": "Max iterations limiter", "group": "Guardrails, policy és tartalombiztonság", "kind": "mcp", "status": "implemented", "descriptionHu": "Agent/tool loop iterációkorlát."},
  {"id": 162, "nameHu": "Session budget limiter", "group": "Guardrails, policy és tartalombiztonság", "kind": "mcp", "status": "implemented", "descriptionHu": "Munkamenetenkénti költéskorlát."},
  {"id": 163, "nameHu": "Message thread ownership", "group": "Guardrails, policy és tartalombiztonság", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Beszélgetésszál tulajdonjog-ellenőrzés."},
  {"id": 164, "nameHu": "Responses ID security", "group": "Guardrails, policy és tartalombiztonság", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Response ID hozzáférés-védelem."},
  {"id": 165, "nameHu": "In-memory cache", "group": "Cache, rate limit és teljesítmény", "kind": "mcp", "status": "implemented", "descriptionHu": "Folyamaton belüli TTL cache."},
  {"id": 166, "nameHu": "Redis cache", "group": "Cache, rate limit és teljesítmény", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Redis-alapú válaszcache és koordináció."},
  {"id": 167, "nameHu": "Redis cluster cache", "group": "Cache, rate limit és teljesítmény", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Cluster mód node-izolációval."},
  {"id": 168, "nameHu": "Dual cache", "group": "Cache, rate limit és teljesítmény", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Memória + Redis kétszintű cache."},
  {"id": 169, "nameHu": "S3 cache", "group": "Cache, rate limit és teljesítmény", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Válaszcache S3-ban."},
  {"id": 170, "nameHu": "GCS cache", "group": "Cache, rate limit és teljesítmény", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Válaszcache Google Cloud Storage-ban."},
  {"id": 171, "nameHu": "Azure Blob cache", "group": "Cache, rate limit és teljesítmény", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Válaszcache Azure Blobban."},
  {"id": 172, "nameHu": "Semantic cache (Redis/Qdrant/Valkey)", "group": "Cache, rate limit és teljesítmény", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Embedding-hasonlóság alapú cache találat."},
  {"id": 173, "nameHu": "Prompt caching támogatás", "group": "Cache, rate limit és teljesítmény", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Provider prompt-cache vezérlés és cache-control hook."},
  {"id": 174, "nameHu": "Prompt cache prediction", "group": "Cache, rate limit és teljesítmény", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Cache-találat előrejelzés és riasztás."},
  {"id": 175, "nameHu": "Cache endpointok és beállítások", "group": "Cache, rate limit és teljesítmény", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Cache CRUD/settings API és UI."},
  {"id": 176, "nameHu": "Dynamic rate limiter v3", "group": "Cache, rate limit és teljesítmény", "kind": "mcp", "status": "implemented", "descriptionHu": "Redis-alapú dinamikus TPM/RPM korlátozás natív változattal."},
  {"id": 177, "nameHu": "Batch rate limiter", "group": "Cache, rate limit és teljesítmény", "kind": "mcp", "status": "implemented", "descriptionHu": "Batch token/kérés korlátozás."},
  {"id": 178, "nameHu": "Model budget limiter", "group": "Cache, rate limit és teljesítmény", "kind": "mcp", "status": "implemented", "descriptionHu": "Modellszintű budget ablakokkal."},
  {"id": 179, "nameHu": "Compression interception", "group": "Cache, rate limit és teljesítmény", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Kontextus-tömörítés kérés előtt (Headroom/Compresr jelleg)."},
  {"id": 180, "nameHu": "Context compaction", "group": "Cache, rate limit és teljesítmény", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Hosszú kontextus tömörítése router/guardrail szinten."},
  {"id": 181, "nameHu": "Websearch interception", "group": "Cache, rate limit és teljesítmény", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Keresés beillesztése chat kérésbe search toolokkal."},
  {"id": 182, "nameHu": "Rust gyorsítómag", "group": "Cache, rate limit és teljesítmény", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Router, token counter, logging Rust crate-ekben."},
  {"id": 183, "nameHu": "Granian/uvloop futtatás", "group": "Cache, rate limit és teljesítmény", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Nagy teljesítményű ASGI szerveropciók."},
  {"id": 184, "nameHu": "Callback rendszer", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "implemented", "descriptionHu": "Success/failure/logging callbackek SDK-ban és proxyban."},
  {"id": 185, "nameHu": "20 UI callback-konfiguráció", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Arize, Braintrust, Datadog, Langfuse, LangSmith, New Relic, S3, SQS stb."},
  {"id": 186, "nameHu": "OpenTelemetry tracing", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "implemented-core", "descriptionHu": "OTel spanok, GenAI semantic convention, OTLP export."},
  {"id": 187, "nameHu": "Langfuse integráció", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Trace és költség Langfuse-ba, OTEL változattal."},
  {"id": 188, "nameHu": "Datadog integráció", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Metrikák, logok, cost management, APM span tagger."},
  {"id": 189, "nameHu": "Prometheus metrikák", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "implemented-core", "descriptionHu": "/metrics jellegű export, külön metrics port/szerver."},
  {"id": 190, "nameHu": "Sentry / hibakövetés", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "needs-data", "descriptionHu": "Sentry SDK a proxy-runtime extrában."},
  {"id": 191, "nameHu": "Helicone, Lunary, PromptLayer, Humanloop", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "implemented-core", "descriptionHu": "LLM observability szolgáltatások bekötése."},
  {"id": 192, "nameHu": "Arize/Phoenix, Opik, Weave, MLflow", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Eval/tracing platformok."},
  {"id": 193, "nameHu": "Galileo, Athina, Argilla, Literal, Langtrace, Traceloop, Logfire, PostHog", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "implemented-core", "descriptionHu": "További logging/eval integrációk."},
  {"id": 194, "nameHu": "ClickHouse spend logger", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Költéslogok ClickHouse-ba batchben."},
  {"id": 195, "nameHu": "S3/GCS/Azure/DynamoDB/SQS log tárolás", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Logok objektumtárolóba/üzenetsorba."},
  {"id": 196, "nameHu": "Azure Sentinel / GCS PubSub", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Biztonsági napló továbbítás SIEM felé."},
  {"id": 197, "nameHu": "Generic API logger", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Tetszőleges HTTP log végpont."},
  {"id": 198, "nameHu": "Slack/email alerting", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Költség, hiba, budget riasztás Slackre/emailben."},
  {"id": 199, "nameHu": "PagerDuty (enterprise)", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "needs-data", "descriptionHu": "Incidens-riasztás PagerDuty felé."},
  {"id": 200, "nameHu": "Performance alertok", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "implemented", "descriptionHu": "Latencia/hibaarány riasztások állapotgéppel."},
  {"id": 201, "nameHu": "Spend/error logok DB-ben", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Kérésenkénti költés, hiba, guardrail és tool index."},
  {"id": 202, "nameHu": "Daily activity analitika", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Napi bontás user/team/org/tag/agent/model szerint."},
  {"id": 203, "nameHu": "Model insights", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Modellhasználati és teljesítmény-insightok."},
  {"id": 204, "nameHu": "User-agent analitika", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Kliens/user-agent szerinti bontás."},
  {"id": 205, "nameHu": "FOCUS költség-export", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "implemented-core", "descriptionHu": "FinOps FOCUS formátum, CloudZero/Vantage/Ternary/PointFive/Lago/OpenMeter."},
  {"id": 206, "nameHu": "Telemetry", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Opcionális termék-telemetria beállításokkal és jelentéssel."},
  {"id": 207, "nameHu": "Lens", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Trace-elemző Lens futások, review, worker, dataset, signal config."},
  {"id": 208, "nameHu": "Shadow eval", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Árnyék-kiértékelés alternatív modelleken."},
  {"id": 209, "nameHu": "Agent tracing", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Agent futások nyomkövetése retencióval."},
  {"id": 210, "nameHu": "Standard logging payload", "group": "Observability, logging, alerting és analitika", "kind": "mcp", "status": "implemented", "descriptionHu": "Egységes logformátum minden callbackhez."},
  {"id": 211, "nameHu": "Prompt management", "group": "Promptok, MCP, A2A, agentek, skills, RAG", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Prompt CRUD, verzió, DB-ben tárolt promptok."},
  {"id": 212, "nameHu": "Dotprompt / generic prompt mgmt", "group": "Promptok, MCP, A2A, agentek, skills, RAG", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Külső prompt-kezelők bekötése."},
  {"id": 213, "nameHu": "MCP kliens SDK-ban", "group": "Promptok, MCP, A2A, agentek, skills, RAG", "kind": "mcp", "status": "implemented-core", "descriptionHu": "MCP toolok hívása LLM completionből."},
  {"id": 214, "nameHu": "MCP szerver registry", "group": "Promptok, MCP, A2A, agentek, skills, RAG", "kind": "mcp", "status": "implemented-core", "descriptionHu": "MCP szerver CRUD, toolset, OAuth, user credentialök."},
  {"id": 215, "nameHu": "MCP semantic filter", "group": "Promptok, MCP, A2A, agentek, skills, RAG", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Releváns toolok szűrése embeddinggel."},
  {"id": 216, "nameHu": "MCP security guardrailok", "group": "Promptok, MCP, A2A, agentek, skills, RAG", "kind": "mcp", "status": "implemented-core", "descriptionHu": "End-user permission, JWT signer, tool policy MCP-hez."},
  {"id": 217, "nameHu": "A2A protokoll SDK", "group": "Promptok, MCP, A2A, agentek, skills, RAG", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Agent üzenetküldés A2A formátumban."},
  {"id": 218, "nameHu": "Agent registry", "group": "Promptok, MCP, A2A, agentek, skills, RAG", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Agent CRUD, revision, identity, retired agent kezelés."},
  {"id": 219, "nameHu": "Agent discovery", "group": "Promptok, MCP, A2A, agentek, skills, RAG", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Agentek felderítése registryből."},
  {"id": 220, "nameHu": "Harness / agent futtatás", "group": "Promptok, MCP, A2A, agentek, skills, RAG", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Claude Code/Codex stb. harness, session resume, sandbox path."},
  {"id": 221, "nameHu": "Skills", "group": "Promptok, MCP, A2A, agentek, skills, RAG", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Skill CRUD, submission, jóváhagyás, Claude Code pluginok."},
  {"id": 222, "nameHu": "Tool registry", "group": "Promptok, MCP, A2A, agentek, skills, RAG", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Tool CRUD és tool policy UI/API."},
  {"id": 223, "nameHu": "RAG endpointok", "group": "Promptok, MCP, A2A, agentek, skills, RAG", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Retrieval-augmented generation segédfüggvények."},
  {"id": 224, "nameHu": "Vector store integrációk", "group": "Promptok, MCP, A2A, agentek, skills, RAG", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Külső vector DB-k bekötése RAG-hoz."},
  {"id": 225, "nameHu": "Extraction", "group": "Promptok, MCP, A2A, agentek, skills, RAG", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Strukturált adatkinyerés dokumentumból."},
  {"id": 226, "nameHu": "Decisions / SystemOne", "group": "Promptok, MCP, A2A, agentek, skills, RAG", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Típusos döntési API (decisions mód)."},
  {"id": 227, "nameHu": "Chat completions külön modul", "group": "Promptok, MCP, A2A, agentek, skills, RAG", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Chat API belső implementációs réteg."},
  {"id": 228, "nameHu": "Accounting modul", "group": "Promptok, MCP, A2A, agentek, skills, RAG", "kind": "mcp", "status": "implemented-core", "descriptionHu": "Költség-elszámolási segédlogika."},
  {"id": 229, "nameHu": "Next.js dashboard", "group": "Admin UI dashboard", "kind": "skill", "status": "prepared-gated", "descriptionHu": "72 page.tsx oldal, külön UI deploymentként is futtatható."},
  {"id": 230, "nameHu": "Home / usage áttekintés", "group": "Admin UI dashboard", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Kezdőlap és használati statisztikák."},
  {"id": 231, "nameHu": "API Keys oldal", "group": "Admin UI dashboard", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Kulcskezelés UI-ban."},
  {"id": 232, "nameHu": "Models & Endpoints oldal", "group": "Admin UI dashboard", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Modellek, deploymentek, endpointok kezelése."},
  {"id": 233, "nameHu": "Model Hub", "group": "Admin UI dashboard", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Publikus/belső modellkatalógus táblával."},
  {"id": 234, "nameHu": "Playground", "group": "Admin UI dashboard", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Modellkipróbálás chat felületen."},
  {"id": 235, "nameHu": "Logs oldal", "group": "Admin UI dashboard", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Kéréslogok keresése/részletei."},
  {"id": 236, "nameHu": "Users / Teams / Organizations", "group": "Admin UI dashboard", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Felhasználó-, team- és szervezetkezelő oldalak."},
  {"id": 237, "nameHu": "Budgets / cost tracking / cost optimization", "group": "Admin UI dashboard", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Budget és költségoptimalizálási oldalak."},
  {"id": 238, "nameHu": "Guardrails és monitor", "group": "Admin UI dashboard", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Guardrail CRUD és monitorozás."},
  {"id": 239, "nameHu": "Policies / tool policies", "group": "Admin UI dashboard", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Policy kezelő felületek."},
  {"id": 240, "nameHu": "MCP Servers / Agents / Skills / Workflows", "group": "Admin UI dashboard", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Agent-ökoszisztéma kezelő oldalak."},
  {"id": 241, "nameHu": "Prompts / Memory / Vector Stores / Artifacts", "group": "Admin UI dashboard", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Prompt, memória, vector store, artifact oldalak."},
  {"id": 242, "nameHu": "Caching / Router settings", "group": "Admin UI dashboard", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Cache és router beállítások UI-ból."},
  {"id": 243, "nameHu": "Logging & Alerts / Alerts", "group": "Admin UI dashboard", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Callback és riasztás beállítás."},
  {"id": 244, "nameHu": "Access Groups / Tag Management", "group": "Admin UI dashboard", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Hozzáférési csoport és címke kezelés."},
  {"id": 245, "nameHu": "Customers / Apps", "group": "Admin UI dashboard", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Customer és app-group kezelés, usage/settings oldalakkal."},
  {"id": 246, "nameHu": "Admin Panel / Control Plane", "group": "Admin UI dashboard", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Admin és vezérlősík oldalak."},
  {"id": 247, "nameHu": "Lens / Telemetry / Aria oldalak", "group": "Admin UI dashboard", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Trace-elemzés és telemetria felületek."},
  {"id": 248, "nameHu": "Transform Request oldal", "group": "Admin UI dashboard", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Kérés-átalakítás kipróbálása."},
  {"id": 249, "nameHu": "UI téma és banner", "group": "Admin UI dashboard", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Dashboard téma, user banner beállítás."},
  {"id": 250, "nameHu": "Chat UI", "group": "Admin UI dashboard", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Végfelhasználói chat saját kulcs/model/log oldalakkal."},
  {"id": 251, "nameHu": "Onboarding / login / connect", "group": "Admin UI dashboard", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Bejelentkezés, SSO, onboarding, csatlakozási oldal."},
  {"id": 252, "nameHu": "Moyai felület", "group": "Admin UI dashboard", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Külön Moyai UI endpointokkal."},
  {"id": 253, "nameHu": "VS Code extension", "group": "Admin UI dashboard", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Gateway modellek VS Code chat providerként."},
  {"id": 254, "nameHu": "litellm parancs", "group": "CLI parancsok", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Proxy szerver indítása (project.scripts)."},
  {"id": 255, "nameHu": "lite parancs", "group": "CLI parancsok", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Vékony kliens CLI fejlesztői gépre, keyringgel."},
  {"id": 256, "nameHu": "litellm-proxy parancs", "group": "CLI parancsok", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Proxy CLI belépési pont."},
  {"id": 257, "nameHu": "Proxy indítási opciók", "group": "CLI parancsok", "kind": "skill", "status": "prepared-gated", "descriptionHu": "host/port/workers/config/model/alias/debug/health/test/ssl/gunicorn/granian stb. (~55 opció)."},
  {"id": 258, "nameHu": "Setup wizard", "group": "CLI parancsok", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Interaktív telepítő/beállító varázsló."},
  {"id": 259, "nameHu": "Config validálás CLI-ból", "group": "CLI parancsok", "kind": "skill", "status": "prepared-gated", "descriptionHu": "--validate_config és migráció-ellenőrzés indítás nélkül."},
  {"id": 260, "nameHu": "lite auth / whoami / logout", "group": "CLI parancsok", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Bejelentkezés PKCE-vel, team választás, Claude config."},
  {"id": 261, "nameHu": "lite chat", "group": "CLI parancsok", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Terminálos chat temperature/max-tokens/system opciókkal."},
  {"id": 262, "nameHu": "lite models", "group": "CLI parancsok", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Modellista, get/delete, regex szűrés, formátumok."},
  {"id": 263, "nameHu": "lite keys", "group": "CLI parancsok", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Kulcslista/létrehozás/törlés/migrálás dry-runnal."},
  {"id": 264, "nameHu": "lite users / teams", "group": "CLI parancsok", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Felhasználó és team kezelés CLI-ból."},
  {"id": 265, "nameHu": "lite credentials", "group": "CLI parancsok", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Credential CRUD és connect, Claude Code kapcsolás."},
  {"id": 266, "nameHu": "lite configure/reconfigure/unconfigure", "group": "CLI parancsok", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Claude/Codex/Antigravity kliensek gatewayre állítása és visszaállítása."},
  {"id": 267, "nameHu": "lite autoroute", "group": "CLI parancsok", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Helyi auto-router configure/start/stop, rejtett up/down aliasokkal."},
  {"id": 268, "nameHu": "lite up/down", "group": "CLI parancsok", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Helyi gateway indítás/leállítás."},
  {"id": 269, "nameHu": "lite config set/get/unset", "group": "CLI parancsok", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Kliens konfiguráció kezelése."},
  {"id": 270, "nameHu": "lite http", "group": "CLI parancsok", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Nyers HTTP kérés gateway felé debughoz."},
  {"id": 271, "nameHu": "lite debug", "group": "CLI parancsok", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Session/body debug, Claude command telepítés."},
  {"id": 272, "nameHu": "lite encryption", "group": "CLI parancsok", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Titkosítás ellenőrzés dry-runnal."},
  {"id": 273, "nameHu": "lite agents / model-groups", "group": "CLI parancsok", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Agent és modellcsoport listázás."},
  {"id": 274, "nameHu": "CLI keyring token tárolás", "group": "CLI parancsok", "kind": "skill", "status": "prepared-gated", "descriptionHu": "OS keyringben tárolt kliens token."},
  {"id": 275, "nameHu": "YAML config: model_list", "group": "Konfiguráció, env, secret, DB és deploy", "kind": "skill", "status": "implemented-core", "descriptionHu": "Modellek/deploymentek deklaratív listája."},
  {"id": 276, "nameHu": "YAML config: litellm_settings", "group": "Konfiguráció, env, secret, DB és deploy", "kind": "skill", "status": "implemented-core", "descriptionHu": "Callbackek, cache, drop_params stb. globális beállítások."},
  {"id": 277, "nameHu": "YAML config: general_settings", "group": "Konfiguráció, env, secret, DB és deploy", "kind": "skill", "status": "implemented-core", "descriptionHu": "Master key, DB, auth és általános proxy beállítások."},
  {"id": 278, "nameHu": "YAML config: router_settings", "group": "Konfiguráció, env, secret, DB és deploy", "kind": "skill", "status": "implemented-core", "descriptionHu": "Routing stratégia, fallback, retry beállítások."},
  {"id": 279, "nameHu": "YAML config: guardrails/policies", "group": "Konfiguráció, env, secret, DB és deploy", "kind": "skill", "status": "implemented-core", "descriptionHu": "Guardrail és policy deklaráció configból."},
  {"id": 280, "nameHu": "YAML config: search_tools/sandbox_tools", "group": "Konfiguráció, env, secret, DB és deploy", "kind": "skill", "status": "implemented-core", "descriptionHu": "Kereső és sandbox eszközök deklarációja."},
  {"id": 281, "nameHu": "YAML config: mcp_servers", "group": "Konfiguráció, env, secret, DB és deploy", "kind": "skill", "status": "implemented-core", "descriptionHu": "MCP szerverek configból."},
  {"id": 282, "nameHu": "YAML include", "group": "Konfiguráció, env, secret, DB és deploy", "kind": "skill", "status": "implemented-core", "descriptionHu": "Config fájlok egymásba ágyazása."},
  {"id": 283, "nameHu": "environment_variables configban", "group": "Konfiguráció, env, secret, DB és deploy", "kind": "skill", "status": "implemented-core", "descriptionHu": "Env változók configból, DB-ben titkosítva tárolva."},
  {"id": 284, "nameHu": "Config DB-ben és override-ok", "group": "Konfiguráció, env, secret, DB és deploy", "kind": "skill", "status": "implemented-core", "descriptionHu": "UI-ból módosítható config, config overrides tábla."},
  {"id": 285, "nameHu": "777 env név statikusan", "group": "Konfiguráció, env, secret, DB és deploy", "kind": "skill", "status": "implemented", "descriptionHu": "Teljes lista függelékben; provider kulcsok és LITELLM_* beállítások."},
  {"id": 286, "nameHu": "Secret managerek", "group": "Konfiguráció, env, secret, DB és deploy", "kind": "skill", "status": "implemented-core", "descriptionHu": "AWS, Google, Azure Key Vault/KMS, HashiCorp Vault, CyberArk, custom."},
  {"id": 287, "nameHu": "Credential titkosítás", "group": "Konfiguráció, env, secret, DB és deploy", "kind": "skill", "status": "implemented-core", "descriptionHu": "DB-ben tárolt kulcsok titkosítása, rotáció/migráció."},
  {"id": 288, "nameHu": "Postgres + Prisma séma", "group": "Konfiguráció, env, secret, DB és deploy", "kind": "skill", "status": "implemented-core", "descriptionHu": "136 Prisma modell: kulcs, team, spend, guardrail, MCP, agent stb."},
  {"id": 289, "nameHu": "DB migrációk", "group": "Konfiguráció, env, secret, DB és deploy", "kind": "skill", "status": "implemented-core", "descriptionHu": "Prisma/Alembic jellegű migráció, proxy-extras csomagban."},
  {"id": 290, "nameHu": "Redis koordináció", "group": "Konfiguráció, env, secret, DB és deploy", "kind": "skill", "status": "implemented-core", "descriptionHu": "Több példány közti rate limit/cache koordináció."},
  {"id": 291, "nameHu": "Docker image és compose", "group": "Konfiguráció, env, secret, DB és deploy", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Quickstart, tracing és liteadmin compose változatok."},
  {"id": 292, "nameHu": "Helm chart", "group": "Konfiguráció, env, secret, DB és deploy", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Kubernetes telepítés HPA/KEDA/PDB/ingress/ServiceMonitor opciókkal, külön gateway/ui/control-plane."},
  {"id": 293, "nameHu": "Terraform AWS/GCP", "group": "Konfiguráció, env, secret, DB és deploy", "kind": "skill", "status": "prepared-gated", "descriptionHu": "ECS Fargate+Aurora+ElastiCache, illetve Cloud Run+Cloud SQL+Memorystore."},
  {"id": 294, "nameHu": "Render/Railway deploy", "group": "Konfiguráció, env, secret, DB és deploy", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Egykattintásos deploy gombok/config."},
  {"id": 295, "nameHu": "FIPS / image aláírás ellenőrzés", "group": "Konfiguráció, env, secret, DB és deploy", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Docker image signature verify és FIPS inventory."},
  {"id": 296, "nameHu": "Opcionális extrák", "group": "Konfiguráció, env, secret, DB és deploy", "kind": "skill", "status": "prepared-gated", "descriptionHu": "proxy, cli, mcp, saml, grpc, mlflow, google, bedrock-realtime stb. pip extrák."},
  {"id": 297, "nameHu": "Python 3.10–3.15 támogatás", "group": "Konfiguráció, env, secret, DB és deploy", "kind": "skill", "status": "prepared-gated", "descriptionHu": "requires-python >=3.10,<3.16, MIT licenc, 1.116.0 verzió."},
  {"id": 298, "nameHu": "Enterprise csomag külön", "group": "Enterprise funkciók", "kind": "skill", "status": "prepared-gated", "descriptionHu": "litellm-enterprise függőségként, enterprise mappa a repóban."},
  {"id": 299, "nameHu": "Licencellenőrzés", "group": "Enterprise funkciók", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Enterprise licenc validálás auth rétegben."},
  {"id": 300, "nameHu": "Enterprise hooks", "group": "Enterprise funkciók", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Fizetős funkciók hook pontjai."},
  {"id": 301, "nameHu": "Enterprise UI", "group": "Enterprise funkciók", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Külön enterprise dashboard részek."},
  {"id": 302, "nameHu": "LiteAdmin", "group": "Enterprise funkciók", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Külön admin felület/szolgáltatás."},
  {"id": 303, "nameHu": "Secret detection pluginok", "group": "Enterprise funkciók", "kind": "skill", "status": "prepared-gated", "descriptionHu": "~90 szolgáltatás-specifikus titokminta (GitHub, AWS, Slack stb.)."},
  {"id": 304, "nameHu": "Llama Guard / LLM Guard", "group": "Enterprise funkciók", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Enterprise guardrail callbackek."},
  {"id": 305, "nameHu": "Enterprise email küldés", "group": "Enterprise funkciók", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Resend/SendGrid/SMTP email budget/riasztáshoz."},
  {"id": 306, "nameHu": "Callback controls", "group": "Enterprise funkciók", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Callbackek finomhangolt vezérlése enterprise szinten."},
  {"id": 307, "nameHu": "Enterprise billing", "group": "Enterprise funkciók", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Számlázási endpointok/logika."},
  {"id": 308, "nameHu": "CloudFormation stack", "group": "Enterprise funkciók", "kind": "skill", "status": "prepared-gated", "descriptionHu": "AWS enterprise telepítési sablon."},
  {"id": 309, "nameHu": "Hosted proxy / enterprise tier", "group": "Enterprise funkciók", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Felügyelt szolgáltatás és enterprise csomag hivatkozások."},
  {"id": 310, "nameHu": "SSO/SCIM/RBAC enterprise irány", "group": "Enterprise funkciók", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Szervezeti identitás és jogosultságkezelés (részben OSS kódban)."},
  {"id": 311, "nameHu": "Audit és compliance", "group": "Enterprise funkciók", "kind": "skill", "status": "prepared-gated", "descriptionHu": "Audit log, compliance endpointok vállalati igényekre."},
  {"id": 312, "nameHu": "Rejtett autoroute up/down alias", "group": "Rejtett, debug, admin és belső funkciók", "kind": "skill", "status": "implemented-core", "descriptionHu": "hidden=True CLI aliasok."},
  {"id": 313, "nameHu": "Debug módok", "group": "Rejtett, debug, admin és belső funkciók", "kind": "skill", "status": "implemented-core", "descriptionHu": "--debug és --detailed_debug proxy indításkor."},
  {"id": 314, "nameHu": "lite debug parancs", "group": "Rejtett, debug, admin és belső funkciók", "kind": "skill", "status": "implemented-core", "descriptionHu": "Utolsó kérés-body-k vizsgálata, session debug."},
  {"id": 315, "nameHu": "MCP debug", "group": "Rejtett, debug, admin és belső funkciók", "kind": "skill", "status": "implemented-core", "descriptionHu": "MCP szerver hibakereső felület."},
  {"id": 316, "nameHu": "Experimental MCP kliens", "group": "Rejtett, debug, admin és belső funkciók", "kind": "skill", "status": "implemented-core", "descriptionHu": "Kísérleti MCP implementáció külön modulban."},
  {"id": 317, "nameHu": "Experimental cost features", "group": "Rejtett, debug, admin és belső funkciók", "kind": "skill", "status": "implemented-core", "descriptionHu": "Kísérleti költségfunkciók spend trackingben."},
  {"id": 318, "nameHu": "_experimental MCP szerver", "group": "Rejtett, debug, admin és belső funkciók", "kind": "skill", "status": "implemented-core", "descriptionHu": "Belső kísérleti MCP szerver mappa."},
  {"id": 319, "nameHu": "Hidden params", "group": "Rejtett, debug, admin és belső funkciók", "kind": "skill", "status": "implemented", "descriptionHu": "Providernek át nem adott belső paraméterek kezelése."},
  {"id": 320, "nameHu": "Internal call metadata", "group": "Rejtett, debug, admin és belső funkciók", "kind": "skill", "status": "implemented", "descriptionHu": "Belső hívások metaadatainak elkülönítése."},
  {"id": 321, "nameHu": "Mock kliensek", "group": "Rejtett, debug, admin és belső funkciók", "kind": "skill", "status": "implemented", "descriptionHu": "Braintrust/Datadog/Helicone/Langfuse stb. mock HTTP kliensek teszteléshez."},
  {"id": 322, "nameHu": "Benchmark scriptek", "group": "Rejtett, debug, admin és belső funkciók", "kind": "skill", "status": "implemented-core", "descriptionHu": "Mock benchmark és health-check benchmark."},
  {"id": 323, "nameHu": "Admin MCP és administrator szerep", "group": "Rejtett, debug, admin és belső funkciók", "kind": "skill", "status": "implemented-core", "descriptionHu": "Admin műveletek MCP-n és dedikált szerepkör."},
  {"id": 324, "nameHu": "Bug report config", "group": "Rejtett, debug, admin és belső funkciók", "kind": "skill", "status": "implemented-core", "descriptionHu": "Hibajelentéshez gyűjtött konfiguráció."},
  {"id": 325, "nameHu": "Dev reload", "group": "Rejtett, debug, admin és belső funkciók", "kind": "skill", "status": "implemented-core", "descriptionHu": "Fejlesztői automatikus újratöltés."},
  {"id": 326, "nameHu": "Lazy OpenAPI snapshot", "group": "Rejtett, debug, admin és belső funkciók", "kind": "skill", "status": "implemented-core", "descriptionHu": "OpenAPI séma lusta generálása/snapshot."},
  {"id": 327, "nameHu": "Rust forwarding", "group": "Rejtett, debug, admin és belső funkciók", "kind": "skill", "status": "implemented-core", "descriptionHu": "Kérések Rust mag felé továbbítása parity szerződéssel."},
  {"id": 328, "nameHu": "Trace codegen", "group": "Rejtett, debug, admin és belső funkciók", "kind": "skill", "status": "implemented-core", "descriptionHu": "Pydantic típusok kódgenerálása trace-ekből (jinja sablon symlinkkel)."},
  {"id": 329, "nameHu": "Scheduler / cron jobok", "group": "Rejtett, debug, admin és belső funkciók", "kind": "skill", "status": "implemented", "descriptionHu": "Ütemezett feladatok DB-ben, APScheduler."},
  {"id": 330, "nameHu": "Spend log cleanup", "group": "Rejtett, debug, admin és belső funkciók", "kind": "skill", "status": "implemented", "descriptionHu": "Régi spend logok ütemezett törlése/retenció."},
  {"id": 331, "nameHu": "UI session cleanup", "group": "Rejtett, debug, admin és belső funkciók", "kind": "skill", "status": "implemented", "descriptionHu": "Lejárt UI session kulcsok takarítása."},
  {"id": 332, "nameHu": "Test promptok", "group": "Rejtett, debug, admin és belső funkciók", "kind": "skill", "status": "implemented-core", "descriptionHu": "Beépített teszt-promptok proxyhoz."},
  {"id": 333, "nameHu": "Deprecated router", "group": "Rejtett, debug, admin és belső funkciók", "kind": "skill", "status": "implemented-core", "descriptionHu": "Régi router API kompatibilitási réteg."},
  {"id": 334, "nameHu": "8088 tesztfájl", "group": "Tesztelés, minőség és fejlesztői eszközök", "kind": "skill", "status": "needs-data", "descriptionHu": "Unit/integration tesztek a tests/ alatt."},
  {"id": 335, "nameHu": "VCR record/replay", "group": "Tesztelés, minőség és fejlesztői eszközök", "kind": "skill", "status": "needs-data", "descriptionHu": "Provider válaszok rögzítése/visszajátszása tesztben."},
  {"id": 336, "nameHu": "Fake OpenAI endpoint", "group": "Tesztelés, minőség és fejlesztői eszközök", "kind": "skill", "status": "implemented-core", "descriptionHu": "Hamis OpenAI szerver integrációs tesztekhez."},
  {"id": 337, "nameHu": "CI és codecov", "group": "Tesztelés, minőség és fejlesztői eszközök", "kind": "skill", "status": "needs-data", "descriptionHu": "GitHub workflow-k, lefedettség, dependabot, security scan configok."},
  {"id": 338, "nameHu": "Lint/typecheck", "group": "Tesztelés, minőség és fejlesztői eszközök", "kind": "skill", "status": "implemented-core", "descriptionHu": "Ruff, mypy, basedpyright dev függőségekben."},
  {"id": 339, "nameHu": "Makefile", "group": "Tesztelés, minőség és fejlesztői eszközök", "kind": "skill", "status": "implemented-core", "descriptionHu": "Fejlesztői parancsok gyűjteménye."},
  {"id": 340, "nameHu": "AGENTS.md útmutatók", "group": "Tesztelés, minőség és fejlesztői eszközök", "kind": "skill", "status": "implemented-core", "descriptionHu": "Repó-, csomag- és teszt-szintű agent instrukciók."},
  {"id": 341, "nameHu": "Greptile config", "group": "Tesztelés, minőség és fejlesztői eszközök", "kind": "skill", "status": "needs-data", "descriptionHu": "Kódreview eszköz konfiguráció."},
];

export function litellmFeatureById(id: number): LitellmFeature | null {
  return LITELLM_FEATURES.find((f) => f.id === id) ?? null;
}

export function litellmFeaturesByGroup(group: string): LitellmFeature[] {
  const g = normalizeHu1693b(group);
  return LITELLM_FEATURES.filter(
    (f) => normalizeHu1693b(f.group).includes(g));
}

export function litellmFeaturesByStatus(
  status: LitellmFeatureStatus,
): LitellmFeature[] {
  return LITELLM_FEATURES.filter((f) => f.status === status);
}

/* ------------------------------------------------------------ */
/* Függelék-regiszterek (provider, search, sandbox, env, DB)     */
/* ------------------------------------------------------------ */

export const LITELLM_PROVIDERS: LitellmProvider[] = [
  {"name": "oathbreaker", "openAiCompatible": false, "category": "cloud"},
  {"name": "refuseless", "openAiCompatible": false, "category": "cloud"},
  {"name": "openai", "openAiCompatible": true, "category": "cloud"},
  {"name": "chatgpt", "openAiCompatible": false, "category": "agent"},
  {"name": "openai_like", "openAiCompatible": true, "category": "gateway"},
  {"name": "jina_ai", "openAiCompatible": true, "category": "cloud"},
  {"name": "xai", "openAiCompatible": true, "category": "search"},
  {"name": "zai", "openAiCompatible": true, "category": "cloud"},
  {"name": "bigmodel", "openAiCompatible": true, "category": "cloud"},
  {"name": "custom_openai", "openAiCompatible": true, "category": "gateway"},
  {"name": "text-completion-openai", "openAiCompatible": true, "category": "cloud"},
  {"name": "cohere", "openAiCompatible": true, "category": "cloud"},
  {"name": "cohere_chat", "openAiCompatible": true, "category": "cloud"},
  {"name": "clarifai", "openAiCompatible": true, "category": "cloud"},
  {"name": "anthropic", "openAiCompatible": true, "category": "cloud"},
  {"name": "anthropic_text", "openAiCompatible": false, "category": "cloud"},
  {"name": "anthropic_google_cloud", "openAiCompatible": false, "category": "cloud"},
  {"name": "bytez", "openAiCompatible": true, "category": "cloud"},
  {"name": "replicate", "openAiCompatible": true, "category": "cloud"},
  {"name": "reducto", "openAiCompatible": false, "category": "image"},
  {"name": "aws_textract", "openAiCompatible": false, "category": "image"},
  {"name": "runwayml", "openAiCompatible": false, "category": "image"},
  {"name": "aws_polly", "openAiCompatible": false, "category": "audio"},
  {"name": "transcribe", "openAiCompatible": false, "category": "audio"},
  {"name": "huggingface", "openAiCompatible": true, "category": "cloud"},
  {"name": "together_ai", "openAiCompatible": true, "category": "cloud"},
  {"name": "openrouter", "openAiCompatible": true, "category": "gateway"},
  {"name": "datarobot", "openAiCompatible": false, "category": "cloud"},
  {"name": "vertex_ai", "openAiCompatible": true, "category": "cloud"},
  {"name": "vertex_ai_beta", "openAiCompatible": false, "category": "cloud"},
  {"name": "gemini", "openAiCompatible": true, "category": "cloud"},
  {"name": "abliteration", "openAiCompatible": false, "category": "cloud"},
  {"name": "ai21", "openAiCompatible": true, "category": "cloud"},
  {"name": "baseten", "openAiCompatible": true, "category": "cloud"},
  {"name": "black_forest_labs", "openAiCompatible": false, "category": "image"},
  {"name": "azure", "openAiCompatible": true, "category": "cloud"},
  {"name": "azure_text", "openAiCompatible": true, "category": "cloud"},
  {"name": "azure_ai", "openAiCompatible": true, "category": "cloud"},
  {"name": "sagemaker", "openAiCompatible": false, "category": "cloud"},
  {"name": "sagemaker_chat", "openAiCompatible": true, "category": "cloud"},
  {"name": "sagemaker_nova", "openAiCompatible": false, "category": "cloud"},
  {"name": "bedrock", "openAiCompatible": false, "category": "cloud"},
  {"name": "vllm", "openAiCompatible": true, "category": "local"},
  {"name": "nlp_cloud", "openAiCompatible": true, "category": "cloud"},
  {"name": "petals", "openAiCompatible": true, "category": "local"},
  {"name": "oobabooga", "openAiCompatible": true, "category": "local"},
  {"name": "ollama", "openAiCompatible": true, "category": "local"},
  {"name": "ollama_chat", "openAiCompatible": true, "category": "local"},
  {"name": "deepinfra", "openAiCompatible": true, "category": "cloud"},
  {"name": "clf_ai_gateway", "openAiCompatible": false, "category": "gateway"},
  {"name": "perplexity", "openAiCompatible": true, "category": "search"},
  {"name": "perplexity_orchestrator", "openAiCompatible": false, "category": "cloud"},
  {"name": "typesafe", "openAiCompatible": false, "category": "cloud"},
  {"name": "parallel_ai", "openAiCompatible": false, "category": "search"},
  {"name": "nace", "openAiCompatible": false, "category": "cloud"},
  {"name": "strands_decider", "openAiCompatible": false, "category": "cloud"},
  {"name": "laya", "openAiCompatible": false, "category": "cloud"},
  {"name": "bespoke", "openAiCompatible": false, "category": "cloud"},
  {"name": "eevo", "openAiCompatible": false, "category": "cloud"},
  {"name": "bivia", "openAiCompatible": false, "category": "cloud"},
  {"name": "empiriolabs", "openAiCompatible": false, "category": "cloud"},
  {"name": "eu_jev", "openAiCompatible": false, "category": "cloud"},
  {"name": "mistral", "openAiCompatible": true, "category": "cloud"},
  {"name": "milvus", "openAiCompatible": false, "category": "vector"},
  {"name": "groq", "openAiCompatible": true, "category": "cloud"},
  {"name": "a2a", "openAiCompatible": false, "category": "agent"},
  {"name": "gigachat", "openAiCompatible": true, "category": "cloud"},
  {"name": "nvidia_nim", "openAiCompatible": true, "category": "cloud"},
  {"name": "nvidia_riva", "openAiCompatible": false, "category": "audio"},
  {"name": "gnani", "openAiCompatible": false, "category": "audio"},
  {"name": "soniox", "openAiCompatible": false, "category": "audio"},
  {"name": "zoom_ai", "openAiCompatible": false, "category": "audio"},
  {"name": "cerebras", "openAiCompatible": true, "category": "cloud"},
  {"name": "nadir", "openAiCompatible": false, "category": "cloud"},
  {"name": "ai21_chat", "openAiCompatible": true, "category": "cloud"},
  {"name": "volcengine", "openAiCompatible": true, "category": "cloud"},
  {"name": "codestral", "openAiCompatible": true, "category": "cloud"},
  {"name": "text-completion-codestral", "openAiCompatible": false, "category": "cloud"},
  {"name": "dashscope", "openAiCompatible": true, "category": "cloud"},
  {"name": "qwencloud", "openAiCompatible": true, "category": "cloud"},
  {"name": "qwen_ai_platform", "openAiCompatible": false, "category": "cloud"},
  {"name": "modelscope", "openAiCompatible": true, "category": "cloud"},
  {"name": "moonshot", "openAiCompatible": true, "category": "cloud"},
  {"name": "publicai", "openAiCompatible": true, "category": "cloud"},
  {"name": "v0", "openAiCompatible": true, "category": "cloud"},
  {"name": "vispark", "openAiCompatible": false, "category": "cloud"},
  {"name": "morph", "openAiCompatible": true, "category": "cloud"},
  {"name": "opencode_go", "openAiCompatible": false, "category": "agent"},
  {"name": "lambda_ai", "openAiCompatible": true, "category": "cloud"},
  {"name": "inception", "openAiCompatible": true, "category": "cloud"},
  {"name": "text-completion-inception", "openAiCompatible": true, "category": "cloud"},
  {"name": "deepseek", "openAiCompatible": true, "category": "search"},
  {"name": "sambanova", "openAiCompatible": true, "category": "cloud"},
  {"name": "maritalk", "openAiCompatible": true, "category": "cloud"},
  {"name": "voyage", "openAiCompatible": true, "category": "cloud"},
  {"name": "cloudflare", "openAiCompatible": true, "category": "cloud"},
  {"name": "xinference", "openAiCompatible": true, "category": "local"},
  {"name": "fireworks_ai", "openAiCompatible": true, "category": "cloud"},
  {"name": "friendliai", "openAiCompatible": true, "category": "cloud"},
  {"name": "featherless_ai", "openAiCompatible": true, "category": "cloud"},
  {"name": "watsonx", "openAiCompatible": true, "category": "cloud"},
  {"name": "scaledown", "openAiCompatible": false, "category": "cloud"},
  {"name": "watsonx_text", "openAiCompatible": false, "category": "cloud"},
  {"name": "triton", "openAiCompatible": false, "category": "local"},
  {"name": "predibase", "openAiCompatible": true, "category": "cloud"},
  {"name": "databricks", "openAiCompatible": true, "category": "cloud"},
  {"name": "databricks_agent", "openAiCompatible": false, "category": "cloud"},
  {"name": "empower", "openAiCompatible": false, "category": "cloud"},
  {"name": "github", "openAiCompatible": true, "category": "cloud"},
  {"name": "ragflow", "openAiCompatible": false, "category": "cloud"},
  {"name": "compactifai", "openAiCompatible": false, "category": "cloud"},
  {"name": "docker_model_runner", "openAiCompatible": true, "category": "local"},
  {"name": "custom", "openAiCompatible": true, "category": "gateway"},
  {"name": "litellm_proxy", "openAiCompatible": true, "category": "gateway"},
  {"name": "hosted_vllm", "openAiCompatible": true, "category": "local"},
  {"name": "tencent", "openAiCompatible": true, "category": "cloud"},
  {"name": "llamafile", "openAiCompatible": true, "category": "local"},
  {"name": "lm_studio", "openAiCompatible": true, "category": "local"},
  {"name": "galadriel", "openAiCompatible": true, "category": "cloud"},
  {"name": "nebius", "openAiCompatible": true, "category": "cloud"},
  {"name": "infinity", "openAiCompatible": false, "category": "cloud"},
  {"name": "deepgram", "openAiCompatible": false, "category": "audio"},
  {"name": "elevenlabs", "openAiCompatible": false, "category": "audio"},
  {"name": "gradium", "openAiCompatible": false, "category": "audio"},
  {"name": "novita", "openAiCompatible": true, "category": "cloud"},
  {"name": "aiohttp_openai", "openAiCompatible": true, "category": "gateway"},
  {"name": "langfuse", "openAiCompatible": false, "category": "gateway"},
  {"name": "humanloop", "openAiCompatible": false, "category": "gateway"},
  {"name": "topaz", "openAiCompatible": false, "category": "image"},
  {"name": "sap", "openAiCompatible": false, "category": "cloud"},
  {"name": "assemblyai", "openAiCompatible": false, "category": "audio"},
  {"name": "azure_speech", "openAiCompatible": false, "category": "audio"},
  {"name": "charity_engine", "openAiCompatible": false, "category": "cloud"},
  {"name": "github_copilot", "openAiCompatible": true, "category": "agent"},
  {"name": "snowflake", "openAiCompatible": true, "category": "cloud"},
  {"name": "gradient_ai", "openAiCompatible": true, "category": "cloud"},
  {"name": "meta_llama", "openAiCompatible": true, "category": "cloud"},
  {"name": "nscale", "openAiCompatible": true, "category": "cloud"},
  {"name": "pg_vector", "openAiCompatible": false, "category": "vector"},
  {"name": "s3_vectors", "openAiCompatible": false, "category": "vector"},
  {"name": "valkey", "openAiCompatible": false, "category": "vector"},
  {"name": "mongodb", "openAiCompatible": false, "category": "vector"},
  {"name": "opensearch", "openAiCompatible": false, "category": "vector"},
  {"name": "helicone", "openAiCompatible": false, "category": "gateway"},
  {"name": "hyperbolic", "openAiCompatible": true, "category": "cloud"},
  {"name": "recraft", "openAiCompatible": false, "category": "image"},
  {"name": "fal_ai", "openAiCompatible": false, "category": "image"},
  {"name": "stability", "openAiCompatible": false, "category": "image"},
  {"name": "heroku", "openAiCompatible": true, "category": "cloud"},
  {"name": "aiml", "openAiCompatible": true, "category": "cloud"},
  {"name": "cometapi", "openAiCompatible": true, "category": "cloud"},
  {"name": "oci", "openAiCompatible": false, "category": "cloud"},
  {"name": "auto_router", "openAiCompatible": false, "category": "agent"},
  {"name": "vercel_ai_gateway", "openAiCompatible": true, "category": "gateway"},
  {"name": "edenai", "openAiCompatible": true, "category": "gateway"},
  {"name": "dotprompt", "openAiCompatible": false, "category": "cloud"},
  {"name": "manus", "openAiCompatible": false, "category": "agent"},
  {"name": "wandb", "openAiCompatible": false, "category": "cloud"},
  {"name": "ovhcloud", "openAiCompatible": true, "category": "cloud"},
  {"name": "scaleway", "openAiCompatible": true, "category": "cloud"},
  {"name": "lemonade", "openAiCompatible": true, "category": "local"},
  {"name": "amazon_nova", "openAiCompatible": false, "category": "cloud"},
  {"name": "a2a_agent", "openAiCompatible": false, "category": "agent"},
  {"name": "langgraph", "openAiCompatible": false, "category": "agent"},
  {"name": "langflow", "openAiCompatible": false, "category": "agent"},
  {"name": "microsoft_365_copilot", "openAiCompatible": false, "category": "agent"},
  {"name": "minimax", "openAiCompatible": true, "category": "cloud"},
  {"name": "synthetic", "openAiCompatible": false, "category": "cloud"},
  {"name": "apertis", "openAiCompatible": false, "category": "cloud"},
  {"name": "nano-gpt", "openAiCompatible": true, "category": "cloud"},
  {"name": "poe", "openAiCompatible": true, "category": "cloud"},
  {"name": "chutes", "openAiCompatible": true, "category": "cloud"},
  {"name": "neosantara", "openAiCompatible": false, "category": "cloud"},
  {"name": "aiand", "openAiCompatible": false, "category": "cloud"},
  {"name": "parasail", "openAiCompatible": true, "category": "cloud"},
  {"name": "xiaomi_mimo", "openAiCompatible": true, "category": "cloud"},
  {"name": "tensormesh", "openAiCompatible": false, "category": "cloud"},
  {"name": "libertai", "openAiCompatible": false, "category": "cloud"},
  {"name": "resetdata", "openAiCompatible": false, "category": "cloud"},
  {"name": "pinstripes", "openAiCompatible": false, "category": "cloud"},
  {"name": "cognition", "openAiCompatible": false, "category": "cloud"},
  {"name": "coralbricks", "openAiCompatible": false, "category": "cloud"},
  {"name": "cortecs", "openAiCompatible": false, "category": "cloud"},
  {"name": "scx-ai", "openAiCompatible": false, "category": "cloud"},
  {"name": "prism", "openAiCompatible": false, "category": "cloud"},
  {"name": "openinfer", "openAiCompatible": false, "category": "cloud"},
  {"name": "inferenceapis", "openAiCompatible": false, "category": "cloud"},
  {"name": "cysuo", "openAiCompatible": false, "category": "cloud"},
  {"name": "hostinger_router", "openAiCompatible": true, "category": "gateway"},
  {"name": "zerogpu", "openAiCompatible": false, "category": "cloud"},
  {"name": "darkbloom", "openAiCompatible": false, "category": "cloud"},
  {"name": "meta", "openAiCompatible": true, "category": "cloud"},
  {"name": "sail", "openAiCompatible": false, "category": "cloud"},
  {"name": "reka", "openAiCompatible": true, "category": "cloud"},
  {"name": "streamlake", "openAiCompatible": false, "category": "cloud"},
  {"name": "wally", "openAiCompatible": false, "category": "cloud"},
  {"name": "huawei_maas", "openAiCompatible": true, "category": "cloud"},
  {"name": "lyceum", "openAiCompatible": false, "category": "cloud"},
  {"name": "coreweave", "openAiCompatible": false, "category": "cloud"},
  {"name": "sarvam", "openAiCompatible": true, "category": "cloud"},
  {"name": "litellm_agent", "openAiCompatible": false, "category": "agent"},
  {"name": "cursor", "openAiCompatible": false, "category": "agent"},
  {"name": "bedrock_mantle", "openAiCompatible": true, "category": "cloud"},
  {"name": "gdc", "openAiCompatible": false, "category": "cloud"},
  {"name": "kyma", "openAiCompatible": false, "category": "cloud"},
];

export const LITELLM_SEARCH_PROVIDERS: string[] = [
  "perplexity", "tavily", "parallel_ai", "exa_ai", "brave", "google_pse",
  "dataforseo", "firecrawl", "fastcrw", "searxng", "linkup", "duckduckgo",
  "searchapi", "serper", "seltz", "you_com", "apiserpent", "tinyfish",
  "agentcore", "nimble", "bing_grounding", "webiq", "deepseek", "xai",
  "litellm_proxy",
];

export const LITELLM_SANDBOX_PROVIDERS: string[] = [
  "e2b", "opensandbox",
];

export const LITELLM_PROVIDER_DIRS: string[] = [
  "a2a", "ai21", "aiml", "aiohttp_openai", "amazon_nova", "anthropic",
  "anthropic_google_cloud", "apiserpent", "aws_polly", "azure", "azure_ai", "base_llm",
  "baseten", "bedrock", "bedrock_mantle", "bespoke", "bigmodel", "bivia",
  "black_forest_labs", "brave", "bytez", "cerebras", "chatgpt", "clarifai",
  "claude_code", "clf_ai_gateway", "cloudflare", "codestral", "codex", "cohere",
  "cometapi", "compactifai", "custom_httpx", "dashscope", "databricks", "dataforseo",
  "datarobot", "deepagents", "deepgram", "deepinfra", "deepseek", "deprecated_providers",
  "docker_model_runner", "duckduckgo", "e2b", "edenai", "eevo", "elevenlabs",
  "empiriolabs", "empower", "eu_jev", "exa_ai", "fal_ai", "fastcrw",
  "featherless_ai", "firecrawl", "fireworks_ai", "friendliai", "galadriel", "gdc",
  "gemini", "gigachat", "github", "github_copilot", "gnani", "google_pse",
  "gradient_ai", "gradium", "groq", "heroku", "hosted_vllm", "huggingface",
  "hyperbolic", "inception", "infinity", "jina_ai", "lambda_ai", "langflow",
  "langgraph", "laya", "lemonade", "linkup", "litellm_proxy", "llamafile",
  "lm_studio", "manus", "meta", "meta_llama", "microsoft_365_copilot", "milvus",
  "minimax", "mistral", "modelscope", "mongodb", "moonshot", "morph",
  "nace", "nadir", "nebius", "nimble", "nlp_cloud", "novita",
  "nscale", "nvidia_nim", "nvidia_riva", "oci", "ollama", "oobabooga",
  "openai", "openai_like", "opencode", "openrouter", "opensandbox", "opensearch",
  "ovhcloud", "parallel_ai", "pass_through", "perplexity", "petals", "pg_vector",
  "pi", "predibase", "ragflow", "recraft", "reducto", "replicate",
  "runwayml", "s3_vectors", "sagemaker", "sail", "sambanova", "sap",
  "scaledown", "scaleway", "searchapi", "searxng", "seltz", "serper",
  "snowflake", "soniox", "stability", "strands_decider", "tavily", "tencent",
  "tinyfish", "together_ai", "tool_loop", "topaz", "triton", "typesafe",
  "v0", "valkey", "vercel_ai_gateway", "vertex_ai", "vllm", "volcengine",
  "voyage", "wandb", "watsonx", "webiq", "xai", "xinference",
  "you_com", "zai", "zoom_ai",
];

/** Függelék C: 777 statikusan gyűjtött env-név (csak nevek, érték soha). */
export const LITELLM_ENV_NAMES: string[] = [
  "ACTIONS_ID_TOKEN_REQUEST_TOKEN", "ACTIONS_ID_TOKEN_REQUEST_URL", "ADAPTIVE_ROUTER_NAME", "ADMIN_AGENT_SERVICE_TOKEN",
  "AGENTOPS_API_KEY", "AGENTOPS_ENVIRONMENT", "AGENTOPS_SERVICE_NAME", "AGENT_TRACING_RETENTION_DAYS",
  "AGY_CA_CERT", "AGY_LLM_GATEWAY_API_KEY", "AGY_LLM_GATEWAY_CA_CERT", "AIM_API_BASE",
  "AIM_API_KEY", "AIOHTTP_SO_KEEPALIVE", "AIOHTTP_TRUST_ENV", "AIRIA_API_KEY",
  "AIRIA_GATEWAY_URL", "AIRIA_TIMEOUT", "AKTO_ACCOUNT_ID", "AKTO_API_KEY",
  "AKTO_GUARDRAIL_API_BASE", "AKTO_VXLAN_ID", "ALACRITTY_SOCKET", "ALERTING_WEBHOOK_URL",
  "ALICE_API_BASE", "ALICE_API_KEY", "ALLOWED_EMAIL_DOMAINS", "ANTHROPIC_API_BASE",
  "ANTHROPIC_API_KEY", "ANTHROPIC_BASE_URL", "ANTHROPIC_TOKEN_COUNTING_BETA_VERSION", "APORIA_API_KEY",
  "APSCHEDULER_COALESCE", "APSCHEDULER_REPLACE_EXISTING", "ARGILLA_API_KEY", "ARGILLA_BASE_URL",
  "ARGILLA_BATCH_SIZE", "ARGILLA_DATASET_NAME", "ARGILLA_SAMPLING_RATE", "ARIZE_API_KEY",
  "ARIZE_ENDPOINT", "ARIZE_HTTP_ENDPOINT", "ARIZE_PROJECT_NAME", "ARIZE_SPACE_ID",
  "ARIZE_SPACE_KEY", "ASSUMED_MAX_INPUT_TOKENS", "ASSUMED_MAX_OUTPUT_TOKENS", "ATHINA_API_KEY",
  "ATHINA_BASE_URL", "AUTO_REDIRECT_UI_LOGIN_TO_SSO", "AWS_ACCESS_KEY_ID", "AWS_BATCH_ROLE_ARN",
  "AWS_DEFAULT_REGION", "AWS_PROFILE_NAME", "AWS_REGION", "AWS_REGION_NAME",
  "AWS_ROLE_ARN", "AWS_ROLE_NAME", "AWS_S3_BUCKET_NAME", "AWS_S3_OUTPUT_BUCKET_NAME",
  "AWS_SECRET_ACCESS_KEY", "AWS_SESSION_NAME", "AWS_SESSION_TOKEN", "AWS_WEB_IDENTITY_TOKEN",
  "AWS_WEB_IDENTITY_TOKEN_FILE", "AZURE_AI_API_BASE", "AZURE_AI_API_KEY", "AZURE_API_BASE",
  "AZURE_API_VERSION", "AZURE_AUTHORITY_HOST", "AZURE_CERTIFICATE_PASSWORD", "AZURE_CERTIFICATE_PATH",
  "AZURE_CLIENT_ID", "AZURE_CLIENT_SECRET", "AZURE_CREDENTIAL", "AZURE_DEFAULT_RESPONSES_API_VERSION",
  "AZURE_DOCUMENT_INTELLIGENCE_API_VERSION", "AZURE_FEDERATED_TOKEN_FILE", "AZURE_KEY_VAULT_URI", "AZURE_PASSWORD",
  "AZURE_SCOPE", "AZURE_SENTINEL_AUDIT_STREAM_NAME", "AZURE_SENTINEL_AUTHORITY_HOST", "AZURE_SENTINEL_CLIENT_ID",
  "AZURE_SENTINEL_CLIENT_SECRET", "AZURE_SENTINEL_DCR_IMMUTABLE_ID", "AZURE_SENTINEL_ENDPOINT", "AZURE_SENTINEL_STREAM_NAME",
  "AZURE_SENTINEL_TENANT_ID", "AZURE_STORAGE_ACCOUNT_KEY", "AZURE_STORAGE_ACCOUNT_NAME", "AZURE_STORAGE_CLIENT_ID",
  "AZURE_STORAGE_CLIENT_SECRET", "AZURE_STORAGE_ENDPOINT_SUFFIX", "AZURE_STORAGE_FILE_SYSTEM", "AZURE_STORAGE_TENANT_ID",
  "AZURE_STORAGE_USE_KEY_PREFIX", "AZURE_STORAGE_USE_TEAM_PREFIX", "AZURE_TENANT_ID", "AZURE_USERNAME",
  "BACKGROUND_INTERACTION_COST_POLLING_ENABLED", "BRAINTRUST_API_BASE", "BRAINTRUST_API_KEY", "BRAINTRUST_MOCK_LATENCY_MS",
  "CARGO_TARGET_DIR", "CATO_API_BASE", "CATO_API_KEY", "CHATGPT_API_BASE",
  "CHATGPT_AUTH_FILE", "CHATGPT_DEFAULT_INSTRUCTIONS", "CHATGPT_ORIGINATOR", "CHATGPT_TOKEN_DIR",
  "CHATGPT_USER_AGENT", "CHATGPT_USER_AGENT_SUFFIX", "CIRCLE_OIDC_TOKEN", "CIRCLE_OIDC_TOKEN_V2",
  "CISCO_AI_DEFENSE_API_BASE", "CISCO_AI_DEFENSE_API_KEY", "CISCO_AI_DEFENSE_TIMEOUT", "CLAUDE_CONFIG_DIR",
  "CLICKHOUSE_DATABASE", "CLICKHOUSE_URL", "CLI_SSO_CLAIM_MAP", "CLOUDZERO_API_KEY",
  "CLOUDZERO_CONNECTION_ID", "CLOUDZERO_TIMEZONE", "CLOUD_CODE_URL", "COHERE_API_BASE",
  "CONFIDENT_API_KEY", "CONFIG_FILE_PATH", "CONTROL_PLANE_DATAPLANES", "CONVERGE_SESSIONS",
  "CO_API_KEY", "CREDENTIAL_ENCRYPTION_KEY", "CS_AIDR_BASE_URL", "CS_AIDR_TOKEN",
  "CURSOR_API_BASE", "CUSTOMER_BUDGET_WEBHOOK_HEADERS", "CUSTOMER_BUDGET_WEBHOOK_URL", "CUSTOM_TIKTOKEN_CACHE_DIR",
  "CYBERARK_ACCOUNT", "CYBERARK_API_BASE", "CYBERARK_API_KEY", "CYBERARK_CLIENT_CERT",
  "CYBERARK_CLIENT_KEY", "CYBERARK_REFRESH_INTERVAL", "CYBERARK_SSL_VERIFY", "CYBERARK_USERNAME",
  "DATABASE_HOST", "DATABASE_NAME", "DATABASE_PASSWORD", "DATABASE_PORT",
  "DATABASE_SCHEMA", "DATABASE_URL", "DATABASE_URL_READ_REPLICA", "DATABASE_USER",
  "DATABASE_USERNAME", "DATABRICKS_API_BASE", "DATABRICKS_API_KEY", "DATABRICKS_CLIENT_ID",
  "DATABRICKS_CLIENT_SECRET", "DATABRICKS_USER_AGENT", "DD_API_KEY", "DD_APP_KEY",
  "DD_BASE_URL", "DD_BATCH_SIZE", "DD_ENV", "DD_SERVICE",
  "DD_SITE", "DD_SOURCE", "DD_TAGS", "DD_TRACER_STREAMING_CHUNK_YIELD_RESOURCE",
  "DD_VERSION", "DEBUG_OTEL", "DEEPKEEP_API_BASE", "DEEPKEEP_API_KEY",
  "DEEPKEEP_FIREWALL_ID", "DEFAULT_HEALTH_CHECK_PROMPT", "DEFAULT_MCP_SEMANTIC_FILTER_EMBEDDING_MODEL", "DEFAULT_SEMANTIC_GUARD_EMBEDDING_MODEL",
  "DEFER_PYDANTIC_BUILD", "DIRECT_URL", "DISABLE_ADMIN_UI", "DISABLE_AIOHTTP_TRANSPORT",
  "DISABLE_AIOHTTP_TRUST_ENV", "DISABLE_SCHEMA_UPDATE", "DOCS_DESCRIPTION", "DOCS_FILTERED",
  "DOCS_TITLE", "DOCS_URL", "DRAIN_ENDPOINT_TOKEN", "DYNAMOAI_API_BASE",
  "DYNAMOAI_API_KEY", "DYNAMOAI_MODEL_ID", "DYNAMOAI_POLICY_IDS", "EMAIL_LOGO_URL",
  "EMAIL_SIGNATURE", "EMAIL_SUBJECT_INVITATION", "EMAIL_SUBJECT_KEY_CREATED", "EMAIL_SUBJECT_KEY_ROTATED",
  "EMAIL_SUPPORT_CONTACT", "ENKRYPTAI_API_BASE", "ENKRYPTAI_API_KEY", "EXPECTED_WINNER",
  "FAL_AI_QUEUE_API_BASE", "FOCUS_CRON_OFFSET", "FOCUS_FORMAT", "FOCUS_FREQUENCY",
  "FOCUS_GCS_BUCKET_NAME", "FOCUS_GCS_PATH_SERVICE_ACCOUNT", "FOCUS_INTERVAL_SECONDS", "FOCUS_PREFIX",
  "FOCUS_PROVIDER", "FOCUS_S3_ACCESS_KEY", "FOCUS_S3_BUCKET_NAME", "FOCUS_S3_ENDPOINT_URL",
  "FOCUS_S3_REGION_NAME", "FOCUS_S3_SECRET_KEY", "FOCUS_S3_SESSION_TOKEN", "GALILEO_API_KEY",
  "GALILEO_BASE_URL", "GALILEO_LOG_STREAM_ID", "GALILEO_PASSWORD", "GALILEO_PROJECT_ID",
  "GALILEO_USERNAME", "GCE_METADATA_HOST", "GCS_BATCH_BUCKET_NAME", "GCS_BATCH_SIZE",
  "GCS_BUCKET_NAME", "GCS_FLUSH_INTERVAL", "GCS_MOCK_LATENCY_MS", "GCS_PATH_SERVICE_ACCOUNT",
  "GCS_PUBSUB_PROJECT_ID", "GCS_PUBSUB_TOPIC_ID", "GCS_USE_BATCHED_LOGGING", "GEMINI_API_BASE",
  "GENERIC_AUTHORIZATION_ENDPOINT", "GENERIC_CLIENT_ID", "GENERIC_CLIENT_SECRET", "GENERIC_CLIENT_STATE",
  "GENERIC_CLIENT_USE_PKCE", "GENERIC_GUARDRAIL_API_BASE", "GENERIC_INCLUDE_CLIENT_ID", "GENERIC_INCLUDE_TOKEN_CLAIMS",
  "GENERIC_LOGGER_ENDPOINT", "GENERIC_LOGGER_HEADERS", "GENERIC_ROLE_MAPPINGS_DEFAULT_ROLE", "GENERIC_ROLE_MAPPINGS_GROUP_CLAIM",
  "GENERIC_ROLE_MAPPINGS_ROLES", "GENERIC_SCOPE", "GENERIC_SSO_HEADERS", "GENERIC_TOKEN_ENDPOINT",
  "GENERIC_USERINFO_ENDPOINT", "GENERIC_USER_DISPLAY_NAME_ATTRIBUTE", "GENERIC_USER_EMAIL_ATTRIBUTE", "GENERIC_USER_EXTRA_ATTRIBUTES",
  "GENERIC_USER_FIRST_NAME_ATTRIBUTE", "GENERIC_USER_ID_ATTRIBUTE", "GENERIC_USER_LAST_NAME_ATTRIBUTE", "GENERIC_USER_PROVIDER_ATTRIBUTE",
  "GENERIC_USER_ROLE_ATTRIBUTE", "GITHUB_ACTIONS", "GITHUB_COPILOT_ACCESS_TOKEN_FILE", "GITHUB_COPILOT_ACCESS_TOKEN_URL",
  "GITHUB_COPILOT_API_BASE", "GITHUB_COPILOT_CLIENT_ID", "GITHUB_COPILOT_DEVICE_CODE_URL", "GITHUB_COPILOT_TOKEN_DIR",
  "GNANI_API_KEY", "GNOME_TERMINAL_SCREEN", "GOOGLE_APPLICATION_CREDENTIALS", "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET", "GOOGLE_CLOUD_PROJECT", "GOOGLE_KMS_RESOURCE_NAME", "GOOGLE_SECRET_MANAGER_ALWAYS_READ_SECRET_MANAGER",
  "GOOGLE_SECRET_MANAGER_PROJECT_ID", "GOOGLE_SECRET_MANAGER_REFRESH_INTERVAL", "GOOGLE_SERVICE_ACCOUNT_JSON", "GRACEFUL_SHUTDOWN_TIMEOUT",
  "GRAYSWAN_API_BASE", "GRAYSWAN_API_KEY", "GRAYSWAN_REASONING_MODE", "GRAYSWAN_VIOLATION_THRESHOLD",
  "GREENSCALE_API_KEY", "GREENSCALE_ENDPOINT", "GUARDRAILS_AI_API_BASE", "HCP_VAULT_ADDR",
  "HCP_VAULT_APPROLE_MOUNT_PATH", "HCP_VAULT_APPROLE_ROLE_ID", "HCP_VAULT_APPROLE_SECRET_ID", "HCP_VAULT_CERT_ROLE",
  "HCP_VAULT_CLIENT_CERT", "HCP_VAULT_CLIENT_KEY", "HCP_VAULT_DATA_KEY", "HCP_VAULT_LOGIN_NAMESPACE",
  "HCP_VAULT_MOUNT_NAME", "HCP_VAULT_NAMESPACE", "HCP_VAULT_PATH_PREFIX", "HCP_VAULT_REFRESH_INTERVAL",
  "HCP_VAULT_SECRET_NAMESPACE", "HCP_VAULT_TOKEN", "HELICONE_API_BASE", "HELICONE_API_KEY",
  "HEROKU_API_BASE", "HEROKU_API_KEY", "HF_API_BASE", "HF_TOKEN",
  "HIDDENLAYER_API_BASE", "HIDDENLAYER_AUTH_URL", "HIDDENLAYER_CLIENT_ID", "HIDDENLAYER_CLIENT_SECRET",
  "HOSTNAME", "HUGGINGFACE_API_BASE", "HUGGINGFACE_API_KEY", "IBM_GUARDRAILS_AUTH_TOKEN",
  "ISSUER_SIGNING_KEY_PEM", "ITERM_PROFILE", "ITERM_PROFILE_NAME", "ITERM_SESSION_ID",
  "JSON_LOGS", "JWT_AUDIENCE", "JWT_ISSUER", "KEEPALIVE_TIMEOUT",
  "KEY", "KITTY_WINDOW_ID", "KONSOLE_VERSION", "LAGO_API_BASE",
  "LAGO_API_CHARGE_BY", "LAGO_API_EVENT_CODE", "LAGO_API_KEY", "LAKERA_API_KEY",
  "LAKERA_GUARD_API_KEY", "LANGFUSE_BASE_URL", "LANGFUSE_DEBUG", "LANGFUSE_FLUSH_AT",
  "LANGFUSE_FLUSH_INTERVAL", "LANGFUSE_HOST", "LANGFUSE_MAX_RETRIES", "LANGFUSE_OTEL_HOST",
  "LANGFUSE_OTEL_TRACES_EXPORT_PATH", "LANGFUSE_PROJECT_ID", "LANGFUSE_PUBLIC_KEY", "LANGFUSE_RELEASE",
  "LANGFUSE_SAMPLE_RATE", "LANGFUSE_SECRET_KEY", "LANGFUSE_TIMEOUT", "LANGFUSE_TRACING_ENVIRONMENT",
  "LANGSMITH_API_KEY", "LANGSMITH_BASE_URL", "LANGSMITH_BATCH_SIZE", "LANGSMITH_DEFAULT_RUN_NAME",
  "LANGSMITH_PROJECT", "LANGSMITH_SAMPLING_RATE", "LANGSMITH_TENANT_ID", "LANGTRACE_API_HOST",
  "LANGTRACE_API_KEY", "LASSO_API_BASE", "LASSO_API_KEY", "LASSO_CONVERSATION_ID",
  "LASSO_USER_ID", "LEGACY_MULTI_INSTANCE_RATE_LIMITING", "LENS_DEV_SEED_COPIES", "LENS_DEV_SEED_TIMEOUT_SECONDS",
  "LENS_DEV_UI_URL", "LENS_GATEWAY_SECRET", "LENS_TRACING_KEY", "LENS_URL",
  "LEVOAI_API_KEY", "LEVOAI_COLLECTOR_URL", "LEVOAI_ORG_ID", "LEVOAI_WORKSPACE_ID",
  "LITELLM_ACCOUNTING_BATCH_DELIVERY_ALERT_COUNT", "LITELLM_ACCOUNTING_DELIVERY_ALERT_BYTES", "LITELLM_ACCOUNTING_DELIVERY_BATCH_SIZE", "LITELLM_ACCOUNTING_DELIVERY_CHECK_INTERVAL_SECONDS",
  "LITELLM_ACCOUNTING_DELIVERY_DRAIN_TIMEOUT_SECONDS", "LITELLM_ACCOUNTING_DELIVERY_ENABLED", "LITELLM_ACCOUNTING_DELIVERY_RETENTION_DAYS", "LITELLM_ACCOUNTING_DELIVERY_TRANSACTION_TIMEOUT_SECONDS",
  "LITELLM_ADMIN_AGENT_URL", "LITELLM_ADMIN_MODEL", "LITELLM_ADMIN_RESPONSE_VIEW", "LITELLM_ADMIN_SCHEMA_MODE",
  "LITELLM_ADMIN_TOOLS", "LITELLM_ANTHROPIC_BETA_HEADERS_URL", "LITELLM_ANTHROPIC_PROMPT_CACHING_TTL", "LITELLM_API_KEY",
  "LITELLM_ASSETS_PATH", "LITELLM_AUTOROUTER_PRESETS_URL", "LITELLM_AZURE_REALTIME_PROTOCOL", "LITELLM_BASE_URL",
  "LITELLM_BIND", "LITELLM_BLOG_POSTS_URL", "LITELLM_BUILTIN_PASS_THROUGH_ROUTES_FIRST", "LITELLM_CLI_SSO_CLAIM_MAP",
  "LITELLM_COMPLETION_PROMPT", "LITELLM_CONFIG_BUCKET_NAME", "LITELLM_CONFIG_BUCKET_OBJECT_KEY", "LITELLM_CONFIG_BUCKET_RELOAD",
  "LITELLM_CONFIG_BUCKET_TYPE", "LITELLM_CONTENT_FILTER_ALLOW_EXTERNAL_PATHS", "LITELLM_CORS_ALLOW_CREDENTIALS", "LITELLM_CORS_ORIGINS",
  "LITELLM_CUSTOM_AUTH_HEADER", "LITELLM_DD_AGENT_HOST", "LITELLM_DD_AGENT_PORT", "LITELLM_DD_LLM_OBS_PORT",
  "LITELLM_DEPLOYMENT_ENVIRONMENT", "LITELLM_DESTRUCTIVE_MIGRATION_QUIET_SECONDS", "LITELLM_DETAILED_TIMING", "LITELLM_DEV_ENV_HOT_RELOAD",
  "LITELLM_DISABLE_ACCESS_LOG_PATHS", "LITELLM_DISABLE_DESTRUCTIVE_MIGRATIONS", "LITELLM_DISABLE_LATEST_RELEASE_CHECK", "LITELLM_DISABLE_LAZY_LOADING",
  "LITELLM_DISABLE_LAZY_ROUTES", "LITELLM_DISABLE_REDACT_SECRETS", "LITELLM_DONT_SHOW_FEEDBACK_BOX", "LITELLM_EMAIL_FALLBACK_LINKS_ANY_USER",
  "LITELLM_EMBEDDING_TEXT", "LITELLM_ENABLE_ADMIN_MCP", "LITELLM_ENABLE_ANTHROPIC_PROMPT_CACHING", "LITELLM_ENABLE_HSTS",
  "LITELLM_ENABLE_ROLES", "LITELLM_ENV_FILE", "LITELLM_EVENT_LOOP", "LITELLM_EXPIRED_UI_SESSION_KEY_CLEANUP_ENABLED",
  "LITELLM_EXTERNAL_URL", "LITELLM_FAVICON_URL", "LITELLM_GATEWAY_URL", "LITELLM_GATE_SLOTS",
  "LITELLM_GATE_SLOT_DIR", "LITELLM_GEMINI_LIVE_DEFER_SETUP", "LITELLM_GLOBAL_MAX_PARALLEL_REQUEST_RETRIES", "LITELLM_GLOBAL_MAX_PARALLEL_REQUEST_RETRY_TIMEOUT",
  "LITELLM_HIDE_DEFAULT_CREDENTIALS_HINT", "LITELLM_HTTP2", "LITELLM_IMAGE", "LITELLM_JSON_OUTPUT",
  "LITELLM_KEY", "LITELLM_KEY_ROTATION_ENABLED", "LITELLM_KEY_ROTATION_GRACE_PERIOD", "LITELLM_LENS_PUBLIC_URL",
  "LITELLM_LENS_SERVICE_TOKEN", "LITELLM_LENS_URL", "LITELLM_LICENSE", "LITELLM_LOCAL_ANTHROPIC_BETA_HEADERS",
  "LITELLM_LOCAL_AUTOROUTER_PRESETS", "LITELLM_LOCAL_BLOG_POSTS", "LITELLM_LOCAL_MODEL_COST_MAP", "LITELLM_LOCAL_POLICY_TEMPLATES",
  "LITELLM_LOG", "LITELLM_LOGGER_NAME", "LITELLM_MASTER_KEY", "LITELLM_MAX_BUDGET_PER_SESSION_TTL",
  "LITELLM_MAX_ITERATIONS_TTL", "LITELLM_MCP_DISCOVERY_CACHE_TTL", "LITELLM_MCP_PUBLIC_URL", "LITELLM_MCP_SERVER_DESCRIPTION",
  "LITELLM_MCP_SERVER_NAME", "LITELLM_MCP_STDIO_EXTRA_COMMANDS", "LITELLM_MCP_TOOLS_LIST_CACHE_TTL", "LITELLM_METER_NAME",
  "LITELLM_MIGRATION_DIR", "LITELLM_MODE", "LITELLM_MODELS_ONLY", "LITELLM_MODELS_YAML",
  "LITELLM_MODEL_COST_MAP_URL", "LITELLM_NON_ROOT", "LITELLM_OFFLINE_MODE", "LITELLM_OIDC_ALLOWED_CREDENTIAL_DIRS",
  "LITELLM_OTEL_BAGGAGE_METADATA_KEYS", "LITELLM_OTEL_BAGGAGE_TEAM_METADATA_KEYS", "LITELLM_OTEL_INTEGRATION_ENABLE_EVENTS", "LITELLM_OTEL_INTEGRATION_ENABLE_METRICS",
  "LITELLM_PORT", "LITELLM_PREFIX_BLOCK_HASHES_SECRET", "LITELLM_PRINT_STANDARD_LOGGING_PAYLOAD", "LITELLM_PROFILE",
  "LITELLM_PROXY_API_BASE", "LITELLM_PROXY_API_KEY", "LITELLM_PROXY_API_KEY_ENV", "LITELLM_PROXY_KEY",
  "LITELLM_PROXY_URL", "LITELLM_PUBLIC_URL", "LITELLM_RATE_LIMIT_WINDOW_SIZE", "LITELLM_READINESS_URL",
  "LITELLM_REASONING_AUTO_SUMMARY", "LITELLM_RELEASE_TAG", "LITELLM_ROUTE_ALL_CHAT_OPENAI_TO_RESPONSES", "LITELLM_SALT_KEY",
  "LITELLM_SECRET_AWS_KMS_LITELLM_LICENSE", "LITELLM_SENSITIVE_ROUTING_TTL", "LITELLM_SSL_CIPHERS", "LITELLM_STRICT_GUARDRAIL_MODES",
  "LITELLM_SUPPRESS_STARTUP_OUTPUT", "LITELLM_TIMEOUT", "LITELLM_TPM_TOKEN_RESERVATION_ENABLED", "LITELLM_UI_API_DOC_BASE_URL",
  "LITELLM_UI_PATH", "LITELLM_UI_SESSION_DURATION", "LITELLM_UI_USE_SI_TERMINOLOGY", "LITELLM_USER_AGENT",
  "LITELLM_USE_CHAT_COMPLETIONS_URL_FOR_ANTHROPIC_MESSAGES", "LITELLM_USE_SHORT_MCP_TOOL_PREFIX", "LITELLM_WORKER_STARTUP_HOOKS", "LITELM_ENVIRONMENT",
  "LITERAL_API_KEY", "LITERAL_API_URL", "LITERAL_BATCH_SIZE", "LLM_SHIELD_PROXY_API_BASE",
  "LLM_SHIELD_PROXY_API_KEY", "LOGFIRE_BASE_URL", "LOGFIRE_TOKEN", "MAVVRIK_API_ENDPOINT",
  "MAVVRIK_API_KEY", "MAVVRIK_CONNECTION_ID", "MAVVRIK_FOCUS_FREQUENCY", "MAVVRIK_FOCUS_MAX_ROWS",
  "MAX_STRING_LENGTH_PROMPT_IN_DB", "MCP_JWT_AUDIENCE", "MCP_JWT_ISSUER", "MCP_JWT_TTL_SECONDS",
  "MCP_NPM_CACHE_DIR", "MCP_TOOL_PREFIX_SEPARATOR", "MICROSOFT_AUTHORIZATION_ENDPOINT", "MICROSOFT_CLIENT_ID",
  "MICROSOFT_CLIENT_SECRET", "MICROSOFT_SERVICE_PRINCIPAL_ID", "MICROSOFT_TENANT", "MICROSOFT_TOKEN_ENDPOINT",
  "MICROSOFT_USERINFO_ENDPOINT", "MICROSOFT_USER_DISPLAY_NAME_ATTRIBUTE", "MICROSOFT_USER_EMAIL_ATTRIBUTE", "MICROSOFT_USER_FIRST_NAME_ATTRIBUTE",
  "MICROSOFT_USER_ID_ATTRIBUTE", "MICROSOFT_USER_LAST_NAME_ATTRIBUTE", "MISTRAL_API_BASE", "NEW_RELIC_APP_NAME",
  "NEW_RELIC_LICENSE_KEY", "NOMA_ANONYMIZE_INPUT", "NOMA_API_BASE", "NOMA_API_KEY",
  "NOMA_APPLICATION_ID", "NOMA_BLOCK_FAILURES", "NOMA_GATEWAY_NAME", "NOMA_MONITOR_MODE",
  "NO_COLOR", "NO_DOCS", "NO_OPENAPI", "NO_PROXY",
  "NO_SWAGGER", "NPM_CONFIG_CACHE", "NUM_WORKERS", "OAUTH_CLIENT_ID",
  "OAUTH_CLIENT_SECRET", "OAUTH_TOKEN_INFO_ENDPOINT", "OAUTH_USER_ID_FIELD_NAME", "OAUTH_USER_ROLE_FIELD_NAME",
  "OAUTH_USER_TEAM_ID_FIELD_NAME", "OLD_MASTER_KEY_SECRET", "OLLAMA_API_KEY", "ONYX_API_BASE",
  "ONYX_API_KEY", "ONYX_TIMEOUT", "OPENAI_API_BASE", "OPENAI_API_KEY",
  "OPENAI_BASE_URL", "OPENAI_CHATGPT_API_BASE", "OPENAI_ORGANIZATION", "OPENAPI_URL",
  "OPENID_BASE_URL", "OPENID_CLIENT_ID", "OPENID_CLIENT_SECRET", "OPENMETER_API_ENDPOINT",
  "OPENMETER_API_KEY", "OPENMETER_EVENT_TYPE", "OPENMETER_TRUST_REQUEST_USER", "OTEL_ENDPOINT",
  "OTEL_ENVIRONMENT_NAME", "OTEL_EXPORTER", "OTEL_EXPORTER_OTLP_CERTIFICATE", "OTEL_EXPORTER_OTLP_ENDPOINT",
  "OTEL_EXPORTER_OTLP_HEADERS", "OTEL_EXPORTER_OTLP_METRICS_PROTOCOL", "OTEL_EXPORTER_OTLP_PROTOCOL", "OTEL_EXPORTER_OTLP_TRACES_HEADERS",
  "OTEL_HEADERS", "OTEL_IGNORE_CONTEXT_PROPAGATION", "OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT", "OTEL_LOGS_EXPORTER",
  "OTEL_METRIC_EXPORT_INTERVAL", "OTEL_MODEL_ID", "OTEL_PYTHON_FASTAPI_EXCLUDED_URLS", "OTEL_SDK_DISABLED",
  "OTEL_SERVICE_NAME", "OTEL_TRACER_NAME", "OVALIX_APPLICATION_ID", "OVALIX_FILE_CHECKPOINT_ID",
  "OVALIX_POST_CHECKPOINT_ID", "OVALIX_PRE_CHECKPOINT_ID", "OVALIX_TRACKER_API_BASE", "OVALIX_TRACKER_API_KEY",
  "PAGERDUTY_API_KEY", "PANGEA_API_BASE", "PANGEA_API_KEY", "PANW_PRISMA_AIRS_API_BASE",
  "PANW_PRISMA_AIRS_API_KEY", "PATH", "PHOENIX_API_KEY", "PHOENIX_COLLECTOR_ENDPOINT",
  "PHOENIX_COLLECTOR_HTTP_ENDPOINT", "PHOENIX_PROJECT_NAME", "PILLAR_API_BASE", "PILLAR_API_KEY",
  "PILLAR_FALLBACK_ON_ERROR", "PILLAR_ON_FLAGGED_ACTION", "PILLAR_TIMEOUT", "PI_TOKEN_ENV",
  "PKCE_STRICT_CACHE_MISS", "POD_NAME", "PORT", "POSTHOG_API_KEY",
  "POSTHOG_API_URL", "PREDIBASE_API_BASE", "PRISMA_CLI_PATH", "PRISMA_HEALTH_WATCHDOG_ENABLED",
  "PRISMA_OFFLINE_MODE", "PRISMA_SCHEMA_PATH", "PROMETHEUS_BUDGET_METRICS_PER_REQUEST_TIMEOUT", "PROMETHEUS_MULTIPROC_DIR",
  "PROMETHEUS_URL", "PROMPTGUARD_API_BASE", "PROMPTGUARD_API_KEY", "PROMPTGUARD_BLOCK_ON_ERROR",
  "PROMPTLAYER_API_KEY", "PROMPT_SECURITY_API_BASE", "PROMPT_SECURITY_API_KEY", "PROMPT_SECURITY_CHECK_TOOL_RESULTS",
  "PROMPT_SECURITY_SYSTEM_PROMPT", "PROMPT_SECURITY_USER", "PROVIDER_API_KEY", "PROVIDER_URL",
  "PROXY_ADMIN_ID", "PROXY_BASE_URL", "PROXY_BATCH_POLLING_ENABLED", "PROXY_DEFAULT_TEAM_DISABLED",
  "PROXY_LOGOUT_URL", "PYROSCOPE_APP_NAME", "PYROSCOPE_SAMPLE_RATE", "PYROSCOPE_SERVER_ADDRESS",
  "PYTHONPATH", "PYTHON_DOTENV_DISABLED", "PYTHON_GC_THRESHOLD", "QDRANT_API_BASE",
  "QDRANT_API_KEY", "QDRANT_URL", "QOSTODIAN_NEXUS_API_BASE", "QUALIFIRE_API_KEY",
  "QUALIFIRE_BASE_URL", "REDIS_CIRCUIT_BREAKER_ENABLED", "REDIS_HOST", "REDIS_MAX_CONNECTIONS",
  "REDIS_PASSWORD", "REDIS_PASSWORD_REFRESH", "REDIS_PORT", "REDIS_SSL",
  "REDIS_URL", "REDIS_USERNAME", "RESEND_API_KEY", "RESEND_FROM_EMAIL",
  "ROOT_REDIRECT_URL", "RUBRIK_API_KEY", "RUBRIK_BATCH_SIZE", "RUBRIK_SAMPLING_RATE",
  "RUBRIK_WEBHOOK_URL", "RUNWAYML_DEFAULT_API_VERSION", "S3_VECTORS_DEFAULT_DISTANCE_METRIC", "SAML_IDP_METADATA_URL",
  "SAML_IDP_METADATA_XML", "SEARXNG_API_BASE", "SENDGRID_API_KEY", "SENDGRID_SENDER_EMAIL",
  "SEND_USER_API_KEY_ALIAS", "SEND_USER_API_KEY_TEAM_ID", "SEND_USER_API_KEY_USER_ID", "SENTRY_DSN",
  "SERVER_ROOT_PATH", "SHELL", "SIGNOZ_INGESTION_KEY", "SINGULR_API_BASE",
  "SINGULR_API_KEY", "SINGULR_BLOCK_ON_ERROR", "SINGULR_ENFORCEMENT_ENTITY_ID", "SINGULR_GUARDRAIL_ID",
  "SKILL_SCANNER_API_KEY", "SLACK_API_CHANNEL", "SLACK_API_SECRET", "SLACK_API_TOKEN",
  "SLACK_APP_TOKEN", "SLACK_BOT_TOKEN", "SLACK_DAILY_REPORT_FREQUENCY", "SLACK_WEBHOOK_URL",
  "SMTP_HOST", "SMTP_PASSWORD", "SMTP_PORT", "SMTP_SENDER_EMAIL",
  "SMTP_SENDER_LOGO", "SMTP_TIMEOUT", "SMTP_TLS", "SMTP_USERNAME",
  "SMTP_USE_SSL", "SPEND_LOGS_URL", "SPEND_LOG_PARTITION_INTERVAL", "SPEND_LOG_SIZE_CHECK_INTERVAL",
  "SSL_CERTIFICATE", "SSL_CERT_FILE", "SSL_ECDH_CURVE", "SSL_SECURITY_LEVEL",
  "SSL_VERIFY", "SWAGGER_URL", "TEAM_METADATA_VALIDATION_SERVICE_URL", "TERM",
  "TERM_PROGRAM", "TERM_PROGRAM_VERSION", "TERM_SESSION_ID", "TERNARY_API_KEY",
  "TERNARY_BASE_URL", "TERNARY_CONNECTION_ID", "TERNARY_EXPORT_FREQUENCY", "TERNARY_EXPORT_INTERVAL_SECONDS",
  "TEST_EMAIL_ADDRESS", "TIKTOKEN_CACHE_DIR", "TINYFISH_AGENT_API_BASE", "TINYFISH_ALLOW_AUTHENTICATED_RUNS",
  "TINYFISH_COST_PER_STEP", "TRAIN_SESSIONS", "UI_LOGO_PATH", "UI_LOGO_PATH_DARK",
  "UI_PASSWORD", "UI_USERNAME", "UPSTREAM_LANGFUSE_SECRET_KEY", "USE_AWS_KMS",
  "USE_PRISMA_DB_PUSH", "USE_V2_MIGRATION_RESOLVER", "UVICORN_TIMEOUT_KEEP_ALIVE", "VALKEY_HOST",
  "VALKEY_PASSWORD", "VALKEY_PORT", "VANTAGE_API_KEY", "VANTAGE_BASE_URL",
  "VANTAGE_EXPORT_FREQUENCY", "VANTAGE_EXPORT_INTERVAL_SECONDS", "VANTAGE_INTEGRATION_TOKEN", "VERTEXAI_CREDENTIALS",
  "VERTEXAI_LOCATION", "VERTEXAI_PROJECT", "VERTEX_LOCATION", "VTE_VERSION",
  "WANDB_API_KEY", "WANDB_HOST", "WANDB_PROJECT_ID", "WEBHOOK_URL",
  "WEZTERM_VERSION", "WINGBACK_API_BASE", "WINGBACK_INTEGRATION_API_KEY", "WIN_THRESHOLD",
  "WORKER_CONFIG", "WT_SESSION", "XECGUARD_API_BASE", "XECGUARD_API_KEY",
  "XECGUARD_BLOCK_ON_ERROR", "ZDOTDIR", "ZSCALER_AI_GUARD_API_KEY", "ZSCALER_AI_GUARD_POLICY_ID",
  "ZSCALER_AI_GUARD_URL",
];

/** Függelék D: 136 Prisma DB-modell neve. */
export const LITELLM_PRISMA_MODELS: string[] = [
  "LiteLLM_BudgetTable", "LiteLLM_AppGroupTable", "LiteLLM_AppGroupCustomerOrgTable",
  "LiteLLM_AppTable", "LiteLLM_AppCustomerOrgTable", "LiteLLM_AppCustomerMemberTable",
  "LiteLLM_CustomerOrganizationTable", "LiteLLM_CustomerTeamTable", "LiteLLM_CustomerMemberTable",
  "LiteLLM_CustomerBudgetIncreaseRequest", "LiteLLM_CredentialsTable", "LiteLLM_ProxyModelTable",
  "LiteLLM_AgentsTable", "LiteLLM_AgentRevision", "LiteLLM_AgentIdentity",
  "LiteLLM_RetiredAgentIdentity", "LiteLLM_RetiredAgent", "LiteLLM_VerifiedSubject",
  "LiteLLM_OrganizationTable", "LiteLLM_ModelTable", "LiteLLM_TeamTable",
  "LiteLLM_ProjectTable", "LiteLLM_DeletedTeamTable", "LiteLLM_UserTable",
  "LiteLLM_Role", "LiteLLM_RoleAssignment", "LiteLLM_ObjectPermissionTable",
  "LiteLLM_MCPServerTable", "LiteLLM_MCPToolsetTable", "LiteLLM_MCPUserCredentials",
  "LiteLLM_UserProviderCredentials", "LiteLLM_MCPUserEnvVars", "LiteLLM_MCPServerOAuthClient",
  "LiteLLM_SSOIdentityAssertion", "LiteLLM_VerificationToken", "LiteLLM_JWTKeyMapping",
  "LiteLLM_DeprecatedVerificationToken", "LiteLLM_DeletedVerificationToken", "LiteLLM_EndUserTable",
  "LiteLLM_ModelAccessGroupBudgetTable", "LiteLLM_TagTable", "LiteLLM_Config",
  "LiteLLM_SpendLogs", "LiteLLM_BudgetWindowSpend", "LiteLLM_ErrorLogs",
  "LiteLLM_UserNotifications", "LiteLLM_TeamMembership", "LiteLLM_OrganizationMembership",
  "LiteLLM_InvitationLink", "LiteLLM_AuditLog", "LiteLLM_DailyUserSpend",
  "LiteLLM_ProviderDailyBilledSpend", "LiteLLM_DailyGlobalSpend", "LiteLLM_DailyOrganizationSpend",
  "LiteLLM_DailyCustomerMemberSpend", "LiteLLM_DailyEndUserSpend", "LiteLLM_DailyAgentSpend",
  "LiteLLM_DailyTeamSpend", "LiteLLM_DailyTagSpend", "LiteLLM_ProxyWorkerHeartbeat",
  "LiteLLM_DestructiveMigration", "LiteLLM_CronJob", "LiteLLM_ScheduledJobRun",
  "LiteLLM_ManagedFileTable", "LiteLLM_ManagedObjectTable", "LiteLLM_ManagedFileContentTable",
  "LiteLLM_ManagedVectorStoreTable", "LiteLLM_ManagedVectorStoresTable", "LiteLLM_GuardrailsTable",
  "LiteLLM_DailyGuardrailMetrics", "LiteLLM_DailyGuardrailUsageUnits", "LiteLLM_DailyPolicyMetrics",
  "LiteLLM_SpendLogGuardrailIndex", "LiteLLM_SpendLogToolIndex", "LiteLLM_DailyToolSpend",
  "LiteLLM_DailyModelUsage", "LiteLLM_DailyGatewayRequests", "LiteLLM_DailyGatewayFailedRequests",
  "LiteLLM_DailyRequestErrors", "LiteLLM_PromptTable", "LiteLLM_HealthCheckTable",
  "LiteLLM_SearchToolsTable", "LiteLLM_SSOConfig", "LiteLLM_ManagedVectorStoreIndexTable",
  "LiteLLM_CacheConfig", "LiteLLM_UISettings", "LiteLLM_ConfigOverrides",
  "LiteLLM_SkillsTable", "LiteLLM_PolicyTable", "LiteLLM_PolicyAttachmentTable",
  "LiteLLM_ToolTable", "LiteLLM_AccessGroupTable", "LiteLLM_ClaudeCodePluginTable",
  "LiteLLM_ClaudeCodePluginVersion", "LiteLLM_SkillSubmission", "LiteLLM_ClaudeCodePluginDownload",
  "LiteLLM_ClaudeCodePluginUpload", "LiteLLM_MemoryTable", "LiteLLM_ArtifactTable",
  "LiteLLM_ArtifactPageTable", "LiteLLM_ArtifactShareTable", "LiteLLM_ArtifactCommentTable",
  "LiteLLM_AdaptiveRouterState", "LiteLLM_AdaptiveRouterSession", "LiteLLM_AutoRouterBaselineComparison",
  "LiteLLM_AutoRouterBaselineObservation", "LiteLLM_AutoRouterSession", "LiteLLM_AutoRouterUserSession",
  "LiteLLM_AutoRouterDailySpend", "LiteLLM_ShadowEvalJob", "LiteLLM_ShadowEvalAttempt",
  "LiteLLM_ShadowEvalFunnel", "LiteLLM_WorkflowRun", "LiteLLM_WorkflowEvent",
  "LiteLLM_WorkflowMessage", "LiteLLM_BackgroundInteractionSettlement", "LiteLLM_BackgroundResponseSettlement",
  "LiteLLM_BackgroundResponseCreator", "LiteLLM_Lens", "LiteLLM_LensRun",
  "LiteLLM_LensReview", "LiteLLM_LensWorker", "LiteLLM_LensIngestionKey",
  "LiteLLM_LensDataset", "LiteLLM_LensSignalConfig", "LiteLLM_LensTraceSignal",
  "LiteLLM_TelemetryReport", "LiteLLM_SpendLogDelivery", "LiteLLM_OrganizationBudgetEmail",
  "LiteLLM_SubscriptionAccountTable", "LiteLLM_Alert", "LiteLLM_PerformanceAlertState",
  "LiteLLM_ChatUIConversation", "LiteLLM_ChatUIMessage", "LiteLLM_ResourceDiscoverySource",
  "LiteLLM_ResourceDiscoveryInventory",
];

/** Függelék B: proxy route-ok "METHOD /path" alakban (1115 bejegyzés). */
export const LITELLM_PROXY_ROUTES: string[] = [
  "DELETE /Groups/{group_id}", "DELETE /Users/{user_id}",
  "DELETE /access_group/{access_group:path}/budget", "DELETE /access_group/{access_group:path}/delete",
  "DELETE /artifact/sharing_limit/gateway", "DELETE /artifact/sharing_limit/{level}/{target_id:path}",
  "DELETE /artifact/{artifact_id}", "DELETE /artifact/{artifact_id}/comments/{comment_id}",
  "DELETE /claude-code/plugins/{plugin_name}", "DELETE /cloudzero/delete",
  "DELETE /config/pass_through_endpoint", "DELETE /config_overrides/cyberark",
  "DELETE /config_overrides/hashicorp_vault", "DELETE /containers/{container_id}",
  "DELETE /credentials/{credential_name:path}", "DELETE /credentials/{credential_name:path}/user_connection",
  "DELETE /customer_members/{customer_member_id}", "DELETE /customer_organizations/{customer_org_id}",
  "DELETE /customer_organizations/{customer_org_id}/default_budgets/{budget_id}", "DELETE /customer_teams/{customer_team_id}",
  "DELETE /fallback/{model}", "DELETE /files/{file_id:path}",
  "DELETE /guardrails/{guardrail_id}", "DELETE /keys/{fleet_key_id}",
  "DELETE /models/{fleet_model_id}", "DELETE /openai/v1/responses/{response_id}",
  "DELETE /organization/delete", "DELETE /organization/member_delete",
  "DELETE /policies/attachments/{attachment_id}", "DELETE /policies/name/{policy_name}/all-versions",
  "DELETE /policies/{policy_id}", "DELETE /project/delete",
  "DELETE /prompts/{prompt_id}", "DELETE /responses/{response_id}",
  "DELETE /roi-calculator/sync", "DELETE /roles/{role_id}",
  "DELETE /schedule/anthropic_beta_headers_reload", "DELETE /schedule/model_cost_map_reload",
  "DELETE /search_tools/{search_tool_id}", "DELETE /server/{server_id}",
  "DELETE /server/{server_id}/oauth-user-credential", "DELETE /server/{server_id}/pin",
  "DELETE /server/{server_id}/user-credential", "DELETE /server/{server_id}/user-env-vars",
  "DELETE /sessions", "DELETE /sync",
  "DELETE /team/{team_id:path}/callback/{callback_name}", "DELETE /teams/{fleet_team_id}",
  "DELETE /toolset/{toolset_id}", "DELETE /users/{user_id:path}/roles/{role_id}",
  "DELETE /v1/access_group/{access_group_id}", "DELETE /v1/agents/{agent_id}",
  "DELETE /v1/containers/{container_id}", "DELETE /v1/evals/{eval_id}",
  "DELETE /v1/evals/{eval_id}/runs/{run_id}", "DELETE /v1/files/{file_id:path}",
  "DELETE /v1/memory/{key:path}", "DELETE /v1/responses/{response_id}",
  "DELETE /v1/skills/{skill_id}", "DELETE /v1/tool/{tool_name:path}/overrides",
  "DELETE /v1/vector_stores/{vector_store_id}", "DELETE /v1/vector_stores/{vector_store_id}/files/{file_id}",
  "DELETE /v1beta/agents/{name}", "DELETE /vantage/delete",
  "DELETE /vector_stores/{vector_store_id}", "DELETE /vector_stores/{vector_store_id}/files/{file_id}",
  "DELETE /{dataplane_id}", "DELETE /{name}",
  "DELETE /{name}", "DELETE /{provider}/v1/files/{file_id:path}",
  "GET /", "GET /",
  "GET /.well-known/agent-skills/index.json", "GET /.well-known/jwks.json",
  "GET /.well-known/litellm-cli-auth", "GET /.well-known/oauth-authorization-server",
  "GET /.well-known/oauth-authorization-server", "GET /.well-known/oauth-authorization-server",
  "GET /.well-known/oauth-authorization-server/{root_path:path}/v1/mcp/oauth", "GET /.well-known/oauth-protected-resource",
  "GET /.well-known/openid-configuration", "GET /.well-known/skills/index.json",
  "GET /Groups", "GET /Groups/{group_id}",
  "GET /ResourceTypes", "GET /ResourceTypes/{resource_type_id}",
  "GET /Schemas", "GET /Schemas/{schema_id:path}",
  "GET /ServiceProviderConfig", "GET /Users",
  "GET /Users/{user_id}", "GET /a2a-agents",
  "GET /a2a/{agent_id}/.well-known/agent-card.json", "GET /a2a/{agent_id}/.well-known/agent.json",
  "GET /access_group/list", "GET /access_group/{access_group:path}/budget",
  "GET /access_group/{access_group:path}/info", "GET /access_groups",
  "GET /active/callbacks", "GET /adaptive_router/state",
  "GET /agent/daily/activity", "GET /alerting/model-deprecations/state",
  "GET /alerting/model-deprecations/tags", "GET /alerting/settings",
  "GET /alerts", "GET /alerts/monitoring",
  "GET /alerts/{alert_id}", "GET /api/plugins",
  "GET /api/plugins/auth-token", "GET /app_budget_groups",
  "GET /app_customer_member_budget_groups", "GET /app_customer_organization_budget_groups",
  "GET /app_group_budget_groups", "GET /apps",
  "GET /artifact/list", "GET /artifact/sharing_limit/effective",
  "GET /artifact/sharing_limit/list", "GET /artifact/{artifact_id}",
  "GET /artifact/{artifact_id}/comments", "GET /audit",
  "GET /audit/{id}", "GET /authorize",
  "GET /authorize/flow", "GET /authorize/mcp-session",
  "GET /auto_router/benchmarks", "GET /auto_router/classifier/default_prompt",
  "GET /auto_router/session", "GET /auto_router/shadow_eval",
  "GET /auto_router/shadow_eval/{job_id}", "GET /auto_router/shadow_eval/{job_id}/rubric_results",
  "GET /backend-api/codex/{endpoint}", "GET /batches",
  "GET /batches/{batch_id:path}", "GET /budget/list",
  "GET /budget/settings", "GET /budgets",
  "GET /cache/settings", "GET /callback",
  "GET /callbacks/configs", "GET /callbacks/list",
  "GET /claude-code/marketplace.json", "GET /claude-code/plugins",
  "GET /claude-code/plugins/{plugin_name}", "GET /claude-code/plugins/{plugin_name}/archive/{digest}.zip",
  "GET /claude-code/plugins/{plugin_name}/downloads", "GET /cloudzero/settings",
  "GET /config/block_requests_for_models_without_pricing", "GET /config/cost_discount_config",
  "GET /config/cost_margin_config", "GET /config/field/info",
  "GET /config/list", "GET /config/pass_through_endpoint",
  "GET /config/pass_through_endpoint/team/{team_id}", "GET /config/yaml",
  "GET /config_overrides/cyberark", "GET /config_overrides/hashicorp_vault",
  "GET /containers", "GET /containers/{container_id}",
  "GET /coordination_redis/settings", "GET /cost_optimization/prompt_caching/requests",
  "GET /credentials", "GET /credentials/by_model/{model_id}",
  "GET /credentials/by_name/{credential_name:path}", "GET /credentials/migrate-encryption/check",
  "GET /credentials/user_connections", "GET /credentials/{credential_name:path}/jwks",
  "GET /cursor/models", "GET /cursor/v1/models",
  "GET /customer/daily/activity", "GET /customer/info",
  "GET /customer/list", "GET /customer_members",
  "GET /customer_members/daily/activity", "GET /customer_members/{customer_member_id}",
  "GET /customer_organization_budget_groups", "GET /customer_organizations",
  "GET /customer_organizations/daily/activity", "GET /customer_organizations/daily/activity/aggregated",
  "GET /customer_organizations/{customer_org_id}", "GET /customer_portal/limits",
  "GET /customer_teams", "GET /customer_teams/daily/activity",
  "GET /customer_teams/{customer_team_id}", "GET /daily",
  "GET /debug/asyncio-tasks", "GET /debug/memory/details",
  "GET /debug/memory/summary", "GET /debug/report",
  "GET /definition", "GET /discover",
  "GET /drift", "GET /email/event_settings",
  "GET /enabled", "GET /end_user/daily/activity",
  "GET /end_user/info", "GET /end_user/list",
  "GET /fallback/login", "GET /fallback/{model}",
  "GET /files", "GET /files/{file_id:path}",
  "GET /files/{file_id:path}/content", "GET /fine_tuning/jobs",
  "GET /fine_tuning/jobs/{fine_tuning_job_id:path}", "GET /gateway/daily/activity",
  "GET /gateway/errors/activity", "GET /get/allowed_ips",
  "GET /get/background_chat_settings", "GET /get/config/callbacks",
  "GET /get/default_team_settings", "GET /get/internal_user_settings",
  "GET /get/latest_release_info", "GET /get/mcp_semantic_filter_settings",
  "GET /get/mcp_tool_search_settings", "GET /get/reference_exchange_rates",
  "GET /get/sso_settings", "GET /get/ui_settings",
  "GET /get/ui_theme_settings", "GET /get/user_banner",
  "GET /get/websearch_interception_settings", "GET /get_favicon",
  "GET /get_image", "GET /get_logo_url",
  "GET /global/activity", "GET /global/activity/cache_hits",
  "GET /global/activity/exceptions", "GET /global/activity/exceptions/deployment",
  "GET /global/activity/model", "GET /global/all_end_users",
  "GET /global/spend", "GET /global/spend/all_tag_names",
  "GET /global/spend/keys", "GET /global/spend/logs",
  "GET /global/spend/models", "GET /global/spend/provider",
  "GET /global/spend/report", "GET /global/spend/tags",
  "GET /global/spend/teams", "GET /guardrails/list",
  "GET /guardrails/submissions", "GET /guardrails/submissions/{guardrail_id}",
  "GET /guardrails/ui/add_guardrail_settings", "GET /guardrails/ui/category_yaml/{category_name}",
  "GET /guardrails/ui/major_airlines", "GET /guardrails/ui/provider_specific_params",
  "GET /guardrails/usage/detail/{guardrail_id}", "GET /guardrails/usage/logs",
  "GET /guardrails/usage/overview", "GET /guardrails/{guardrail_id}",
  "GET /guardrails/{guardrail_id}/info", "GET /health",
  "GET /health/backlog", "GET /health/deployment_warnings",
  "GET /health/drain", "GET /health/history",
  "GET /health/latest", "GET /health/license",
  "GET /health/liveliness", "GET /health/liveness",
  "GET /health/readiness", "GET /health/readiness/details",
  "GET /health/services", "GET /health/shared-status",
  "GET /healthz", "GET /identities",
  "GET /inventory", "GET /invitation/info",
  "GET /jwt/key/mapping/info", "GET /jwt/key/mapping/list",
  "GET /key/aliases", "GET /key/fleet/info",
  "GET /key/fleet/list", "GET /key/info",
  "GET /key/list", "GET /key/spend/report",
  "GET /keys", "GET /keys/{fleet_key_id}/desired",
  "GET /keys/{fleet_key_id}/status", "GET /login/resume",
  "GET /managed/settings", "GET /mcp-servers",
  "GET /me", "GET /memory-usage",
  "GET /memory-usage-in-mem-cache", "GET /memory-usage-in-mem-cache-items",
  "GET /memory/settings", "GET /model-insights",
  "GET /model-insights/tasks", "GET /model/cost_map/source",
  "GET /model/deprecations", "GET /model/info",
  "GET /model/metrics", "GET /model/metrics/exceptions",
  "GET /model/metrics/slow_responses", "GET /model/provider_plugins",
  "GET /model/settings", "GET /model/streaming_metrics",
  "GET /model/{model_id}/kubernetes_pods", "GET /model_group/info",
  "GET /model_hub", "GET /model_hub/{facet}",
  "GET /models", "GET /models",
  "GET /models/managed", "GET /models/{fleet_model_id}/desired",
  "GET /models/{fleet_model_id}/status", "GET /models/{model_id}",
  "GET /network/client-ip", "GET /oauth/github/installed",
  "GET /oauth/{provider}/callback", "GET /ocsf",
  "GET /onboarding/get_token", "GET /openai/v1/responses/{response_id}",
  "GET /openai/v1/responses/{response_id}/input_items", "GET /openapi-registry",
  "GET /organization/daily/activity", "GET /organization/info",
  "GET /organization/list", "GET /organization/spend/report",
  "GET /otel-spans", "GET /ping",
  "GET /placeholders", "GET /policies/attachments/list",
  "GET /policies/attachments/{attachment_id}", "GET /policies/compare",
  "GET /policies/list", "GET /policies/name/{policy_name}/versions",
  "GET /policies/usage/overview", "GET /policies/{policy_id}",
  "GET /policies/{policy_id}/resolved-guardrails", "GET /policy/info/{policy_name}",
  "GET /policy/list", "GET /policy/templates",
  "GET /project/info", "GET /project/list",
  "GET /prompts/list", "GET /prompts/{prompt_id}",
  "GET /prompts/{prompt_id}/info", "GET /prompts/{prompt_id}/versions",
  "GET /provider/budgets", "GET /public/agent_hub",
  "GET /public/agents/fields", "GET /public/artifact",
  "GET /public/autorouter_presets", "GET /public/complexity_router/fuse_presets",
  "GET /public/complexity_router/scorer_defaults", "GET /public/endpoints",
  "GET /public/litellm_blog_posts", "GET /public/litellm_model_cost_map",
  "GET /public/mcp_hub", "GET /public/model_hub",
  "GET /public/model_hub/info", "GET /public/providers",
  "GET /public/providers/fields", "GET /public/skill_hub",
  "GET /readyz", "GET /redis/info",
  "GET /registry.json", "GET /report",
  "GET /repositories", "GET /resources",
  "GET /resources/{resource_type}/{resource_id}/models", "GET /responses/{response_id}",
  "GET /responses/{response_id}/input_items", "GET /robots.txt",
  "GET /roi-calculator/report", "GET /roi-calculator/repositories",
  "GET /roi-calculator/settings", "GET /roi-calculator/sync",
  "GET /roles", "GET /router/fields",
  "GET /router/settings", "GET /routes",
  "GET /schedule/anthropic_beta_headers_reload/status", "GET /schedule/model_cost_map_reload/status",
  "GET /search/tools", "GET /search_tools/list",
  "GET /search_tools/ui/available_providers", "GET /search_tools/{search_tool_id}",
  "GET /server", "GET /server/health",
  "GET /server/oauth/{server_id}/authorize", "GET /server/submissions",
  "GET /server/{server_id}", "GET /server/{server_id}/oauth-user-credential/status",
  "GET /server/{server_id}/user-credentials", "GET /server/{server_id}/user-env-vars",
  "GET /sessions", "GET /settings",
  "GET /settings", "GET /skill-hub/submissions/{submission_id}/scan",
  "GET /sources", "GET /spend/capture_rate",
  "GET /spend/keys", "GET /spend/logs",
  "GET /spend/logs/session/ui", "GET /spend/logs/ui",
  "GET /spend/logs/ui/{request_id}", "GET /spend/logs/v2",
  "GET /spend/tags", "GET /spend/users",
  "GET /spend_logs/end_users", "GET /spend_logs/users",
  "GET /sso/callback", "GET /sso/cli/poll/{key_id}",
  "GET /sso/debug/callback", "GET /sso/debug/login",
  "GET /sso/get/ui_settings", "GET /sso/key/generate",
  "GET /sso/readiness", "GET /sso/saml/login",
  "GET /sso/saml/metadata", "GET /status",
  "GET /summary", "GET /sync",
  "GET /tag/daily/activity", "GET /tag/dau",
  "GET /tag/distinct", "GET /tag/list",
  "GET /tag/mau", "GET /tag/summary",
  "GET /tag/user-agent/per-user-analytics", "GET /tag/wau",
  "GET /team/available", "GET /team/daily/activity",
  "GET /team/filter/ui", "GET /team/info",
  "GET /team/list", "GET /team/metadata_schema",
  "GET /team/permissions_list", "GET /team/spend/by_user",
  "GET /team/spend/report", "GET /team/{team_id:path}/callback",
  "GET /team/{team_id}/members/me", "GET /teams",
  "GET /teams/{fleet_team_id}/status", "GET /teams/{team_id}/members",
  "GET /telemetry/reports", "GET /telemetry/settings",
  "GET /telemetry/ui_events/enabled", "GET /test",
  "GET /tools", "GET /tools/list",
  "GET /toolset", "GET /toolset/{toolset_id}",
  "GET /top", "GET /usage",
  "GET /user-credentials", "GET /user-env-vars/status",
  "GET /user/available_roles", "GET /user/available_users",
  "GET /user/daily/activity", "GET /user/filter/ui",
  "GET /user/info", "GET /user/list",
  "GET /user/spend/report", "GET /users/me",
  "GET /users/me/permissions", "GET /users/{user_id:path}/roles",
  "GET /utils/model_info", "GET /utils/supported_openai_params",
  "GET /v1/access_group", "GET /v1/access_group/{access_group_id}",
  "GET /v1/agents", "GET /v1/agents/identity/providers",
  "GET /v1/agents/identity/providers/okta", "GET /v1/agents/{agent_id}",
  "GET /v1/agents/{agent_id}/identity", "GET /v1/batches",
  "GET /v1/batches/{batch_id:path}", "GET /v1/change_requests",
  "GET /v1/change_requests/agents", "GET /v1/change_requests/{change_id}",
  "GET /v1/containers", "GET /v1/containers/{container_id}",
  "GET /v1/evals", "GET /v1/evals/{eval_id}",
  "GET /v1/evals/{eval_id}/runs", "GET /v1/evals/{eval_id}/runs/{run_id}",
  "GET /v1/files", "GET /v1/files/{file_id:path}",
  "GET /v1/files/{file_id:path}/content", "GET /v1/fine_tuning/jobs",
  "GET /v1/fine_tuning/jobs/{fine_tuning_job_id:path}", "GET /v1/indexes",
  "GET /v1/mcp/oauth/authorize", "GET /v1/memory",
  "GET /v1/memory/{key:path}", "GET /v1/model/deprecations",
  "GET /v1/model/info", "GET /v1/models",
  "GET /v1/models/{model_id}", "GET /v1/responses/{response_id}",
  "GET /v1/responses/{response_id}/input_items", "GET /v1/search/tools",
  "GET /v1/skills", "GET /v1/skills/{skill_id}",
  "GET /v1/skills/{skill_id}/archive", "GET /v1/tool/list",
  "GET /v1/tool/policy/options", "GET /v1/tool/spend",
  "GET /v1/tool/{tool_name:path}", "GET /v1/tool/{tool_name:path}/detail",
  "GET /v1/tool/{tool_name:path}/logs", "GET /v1/vector_store/list",
  "GET /v1/vector_stores", "GET /v1/vector_stores/{vector_store_id}",
  "GET /v1/vector_stores/{vector_store_id}/files", "GET /v1/vector_stores/{vector_store_id}/files/{file_id}",
  "GET /v1/vector_stores/{vector_store_id}/files/{file_id}/content", "GET /v1/videos",
  "GET /v1/videos/characters/{character_id}", "GET /v1/videos/{video_id}",
  "GET /v1/videos/{video_id}/content", "GET /v1/workflows/runs",
  "GET /v1/workflows/runs/{run_id}", "GET /v1/workflows/runs/{run_id}/events",
  "GET /v1/workflows/runs/{run_id}/messages", "GET /v1beta/agents",
  "GET /v1beta/agents/{name}", "GET /v1beta/agents/{name}/versions",
  "GET /v1internal/operations/{operation}", "GET /v2/guardrails/list",
  "GET /v2/model/info", "GET /v2/team/list",
  "GET /v2/user/info", "GET /vantage/settings",
  "GET /vector_store/list", "GET /vector_stores",
  "GET /vector_stores/{vector_store_id}", "GET /vector_stores/{vector_store_id}/files",
  "GET /vector_stores/{vector_store_id}/files/{file_id}", "GET /vector_stores/{vector_store_id}/files/{file_id}/content",
  "GET /videos", "GET /videos/characters/{character_id}",
  "GET /videos/{video_id}", "GET /videos/{video_id}/content",
  "GET /{app_group_id}", "GET /{app_group_id}/customer_organizations",
  "GET /{app_id}", "GET /{app_id}/customer_members/{customer_member_id}",
  "GET /{app_id}/customer_organizations/{customer_org_id}", "GET /{dataplane_id}",
  "GET /{dataplane_id}/health", "GET /{dataplane_id}/whoami",
  "GET /{mcp_server_name}/authorize", "GET /{name}",
  "GET /{name}/archive", "GET /{name}/content",
  "GET /{name}/downloads/export", "GET /{name}/versions",
  "GET /{name}/versions/{version_id}", "GET /{name}/versions/{version_id}/archive",
  "GET /{provider}/v1/batches", "GET /{provider}/v1/batches/{batch_id:path}",
  "GET /{provider}/v1/files", "GET /{provider}/v1/files/{file_id:path}",
  "GET /{provider}/v1/files/{file_id:path}/content", "GET /{request_id}",
  "GET /{submission_id}", "GET /{submission_id}/archive",
  "PATCH /Groups/{group_id}", "PATCH /Users/{user_id}",
  "PATCH /alerts", "PATCH /alerts/monitoring",
  "PATCH /alerts/{alert_id}", "PATCH /app_budget_groups",
  "PATCH /app_customer_member_budget_groups", "PATCH /app_customer_organization_budget_groups",
  "PATCH /app_group_budget_groups", "PATCH /artifact/{artifact_id}",
  "PATCH /artifact/{artifact_id}/comments/{comment_id}", "PATCH /config/block_requests_for_models_without_pricing",
  "PATCH /config/cost_discount_config", "PATCH /config/cost_margin_config",
  "PATCH /credentials/{credential_name:path}", "PATCH /customer_members/{customer_member_id}",
  "PATCH /customer_organization_budget_groups", "PATCH /customer_organizations/{customer_org_id}",
  "PATCH /customer_organizations/{customer_org_id}/default_budgets", "PATCH /customer_organizations/{customer_org_id}/default_budgets/{budget_id}",
  "PATCH /customer_teams/{customer_team_id}", "PATCH /email/event_settings",
  "PATCH /guardrails/{guardrail_id}", "PATCH /health/deployment_warnings/{warning_id}",
  "PATCH /model/{model_id}/update", "PATCH /organization/member_update",
  "PATCH /organization/update", "PATCH /prompts/{prompt_id}",
  "PATCH /sources/{source_id}", "PATCH /team/{team_id}",
  "PATCH /update/background_chat_settings", "PATCH /update/default_team_settings",
  "PATCH /update/internal_user_settings", "PATCH /update/mcp_semantic_filter_settings",
  "PATCH /update/mcp_tool_search_settings", "PATCH /update/sso_settings",
  "PATCH /update/ui_settings", "PATCH /update/ui_theme_settings",
  "PATCH /update/user_banner", "PATCH /update/websearch_interception_settings",
  "PATCH /v1/agents/{agent_id}", "PATCH /v1/workflows/runs/{run_id}",
  "PATCH /v2/organization/{organization_id}", "PATCH /{app_group_id}",
  "PATCH /{app_id}", "POST /Groups",
  "POST /Users", "POST /a2a/{agent_id}",
  "POST /a2a/{agent_id}/message/send", "POST /a2a/{agent_id}/message/stream",
  "POST /access_group/new", "POST /add/allowed_ip",
  "POST /api/event_logging/batch", "POST /apply_guardrail",
  "POST /artifact/{artifact_id}/comments", "POST /audio/speech",
  "POST /audio/transcriptions", "POST /authorize/complete",
  "POST /auto_router/availability", "POST /auto_router/classifier/default_prompt",
  "POST /auto_router/shadow_eval/rubric/start", "POST /auto_router/shadow_eval/start",
  "POST /auto_router/shadow_eval/{job_id}/stop", "POST /auto_router/test_routing",
  "POST /auto_router/validate_complexity_router_config", "POST /backend-api/codex/{endpoint}",
  "POST /batches", "POST /batches/{batch_id:path}/cancel",
  "POST /bespoke/v1/systemone", "POST /budget/delete",
  "POST /budget/info", "POST /budget/new",
  "POST /budget/update", "POST /cache/settings",
  "POST /cache/settings/test", "POST /chat/completions",
  "POST /claude-code/plugins", "POST /claude-code/plugins/upload",
  "POST /claude-code/plugins/{plugin_name}/disable", "POST /claude-code/plugins/{plugin_name}/enable",
  "POST /cloudzero/dry-run", "POST /cloudzero/export",
  "POST /cloudzero/init", "POST /completions",
  "POST /compliance/eu-ai-act", "POST /compliance/gdpr",
  "POST /comprehendmedical", "POST /comprehendmedical/{operation}",
  "POST /config/callback/delete", "POST /config/field/delete",
  "POST /config/field/update", "POST /config/pass_through_endpoint",
  "POST /config/pass_through_endpoint/{endpoint_id}", "POST /config/update",
  "POST /config_overrides/cyberark", "POST /config_overrides/cyberark/test_connection",
  "POST /config_overrides/hashicorp_vault", "POST /config_overrides/hashicorp_vault/test_connection",
  "POST /containers", "POST /coordination_redis/settings",
  "POST /coordination_redis/settings/test", "POST /cost/estimate",
  "POST /cost/predict-cache", "POST /credentials",
  "POST /credentials/migrate-encryption", "POST /credentials/nvidia_nim/models",
  "POST /credentials/{credential_name:path}/user_connection/claude_code", "POST /credentials/{credential_name:path}/user_connection/poll",
  "POST /credentials/{credential_name:path}/user_connection/start", "POST /cursor/chat/completions",
  "POST /customer/block", "POST /customer/delete",
  "POST /customer/new", "POST /customer/unblock",
  "POST /customer/update", "POST /customer_members",
  "POST /customer_members/upsert", "POST /customer_organizations",
  "POST /customer_organizations/upsert", "POST /customer_organizations/{customer_org_id}/default_budgets",
  "POST /customer_teams", "POST /debug/memory/gc/configure",
  "POST /decisions", "POST /delete",
  "POST /delete", "POST /delete/allowed_ip",
  "POST /email/event_settings/reset", "POST /embeddings",
  "POST /end_user/block", "POST /end_user/delete",
  "POST /end_user/new", "POST /end_user/unblock",
  "POST /end_user/update", "POST /engines/{model:path}/chat/completions",
  "POST /engines/{model:path}/completions", "POST /engines/{model:path}/embeddings",
  "POST /eu_jev/v1/systemone", "POST /extraction",
  "POST /fallback", "POST /files",
  "POST /fine_tuning/jobs", "POST /fine_tuning/jobs/{fine_tuning_job_id:path}/cancel",
  "POST /flushall", "POST /global/spend/end_users",
  "POST /global/spend/refresh", "POST /global/spend/reset",
  "POST /guardrails", "POST /guardrails/apply_guardrail",
  "POST /guardrails/register", "POST /guardrails/submissions/{guardrail_id}/approve",
  "POST /guardrails/submissions/{guardrail_id}/reject", "POST /guardrails/test_custom_code",
  "POST /guardrails/validate_blocked_words_file", "POST /health/test_connection",
  "POST /images/edits", "POST /images/generations",
  "POST /import", "POST /introspect",
  "POST /invitation/delete", "POST /invitation/new",
  "POST /invitation/update", "POST /jwt/key/mapping/delete",
  "POST /jwt/key/mapping/new", "POST /jwt/key/mapping/update",
  "POST /key/block", "POST /key/bulk_update",
  "POST /key/delete", "POST /key/fleet/delete",
  "POST /key/generate", "POST /key/health",
  "POST /key/regenerate", "POST /key/service-account/generate",
  "POST /key/unblock", "POST /key/update",
  "POST /key/{key:path}/regenerate", "POST /key/{key:path}/reset_spend",
  "POST /keys/adopt", "POST /keys/{fleet_key_id}/release",
  "POST /laya/v1/systemone", "POST /lazy/warm/{name}",
  "POST /live/sessions", "POST /log-event",
  "POST /login", "POST /login",
  "POST /logs", "POST /make_public",
  "POST /model/block", "POST /model/delete",
  "POST /model/new", "POST /model/unblock",
  "POST /model/update", "POST /model/{model_id}/fleet/compare",
  "POST /model_group/make_public", "POST /model_hub/update_useful_links",
  "POST /models/adopt", "POST /models/{fleet_model_id}/release",
  "POST /models/{model_name:path}:countTokens", "POST /models/{model_name:path}:generateContent",
  "POST /models/{model_name:path}:streamGenerateContent", "POST /moderations",
  "POST /moyai/connect/start", "POST /new",
  "POST /oauth/device_authorization", "POST /oauth/revoke",
  "POST /oauth/token", "POST /oauth/{provider}/start",
  "POST /ocr", "POST /onboarding/claim_token",
  "POST /openai/deployments/{model:path}/chat/completions", "POST /openai/deployments/{model:path}/completions",
  "POST /openai/deployments/{model:path}/embeddings", "POST /openai/deployments/{model:path}/images/edits",
  "POST /openai/deployments/{model:path}/images/generations", "POST /openai/v1/live/sessions",
  "POST /openai/v1/realtime/calls", "POST /openai/v1/realtime/client_secrets",
  "POST /openai/v1/realtime/transcription_sessions", "POST /openai/v1/responses",
  "POST /openai/v1/responses/compact", "POST /openai/v1/responses/input_tokens",
  "POST /openai/v1/responses/{response_id}/cancel", "POST /organization/info",
  "POST /organization/member_add", "POST /organization/new",
  "POST /placeholders/{user_id}/merge", "POST /policies",
  "POST /policies/attachments", "POST /policies/attachments/estimate-impact",
  "POST /policies/name/{policy_name}/versions", "POST /policies/resolve",
  "POST /policies/test-pipeline", "POST /policy/templates/enrich",
  "POST /policy/templates/enrich/stream", "POST /policy/templates/suggest",
  "POST /policy/templates/test", "POST /policy/test",
  "POST /policy/validate", "POST /project/new",
  "POST /project/update", "POST /prompts",
  "POST /prompts/test", "POST /public/artifact/upload",
  "POST /queue/chat/completions", "POST /rag/ingest",
  "POST /rag/query", "POST /realtime/calls",
  "POST /realtime/client_secrets", "POST /realtime/transcription_sessions",
  "POST /realtime/translations/calls", "POST /realtime/translations/client_secrets",
  "POST /register", "POST /reload/anthropic_beta_headers",
  "POST /reload/model_cost_map", "POST /rerank",
  "POST /responses", "POST /responses/compact",
  "POST /responses/input_tokens", "POST /responses/{response_id}/cancel",
  "POST /resume", "POST /revoke",
  "POST /roi-calculator/connections/test", "POST /roi-calculator/setup/reset",
  "POST /roi-calculator/sync", "POST /roles",
  "POST /scan", "POST /scan",
  "POST /schedule/anthropic_beta_headers_reload", "POST /schedule/model_cost_map_reload",
  "POST /search", "POST /search/{search_tool_name}",
  "POST /search_tools", "POST /search_tools/test_connection",
  "POST /server", "POST /server/import",
  "POST /server/install", "POST /server/oauth/session",
  "POST /server/oauth/{server_id}/register", "POST /server/oauth/{server_id}/token",
  "POST /server/register", "POST /server/{server_id}/oauth-user-credential",
  "POST /server/{server_id}/pin", "POST /server/{server_id}/user-credential",
  "POST /server/{server_id}/user-env-vars", "POST /session/logout",
  "POST /skill-hub/submissions/{submission_id}/scan", "POST /sources",
  "POST /sources/{source_id}/sync", "POST /spend/calculate",
  "POST /sso/cli/complete/{login_id}", "POST /sso/cli/start",
  "POST /sso/saml/callback", "POST /stop",
  "POST /sync", "POST /systemone",
  "POST /tag/delete", "POST /tag/info",
  "POST /tag/new", "POST /tag/update",
  "POST /team/block", "POST /team/bulk_member_add",
  "POST /team/delete", "POST /team/key/bulk_generate",
  "POST /team/key/bulk_update", "POST /team/member_add",
  "POST /team/member_delete", "POST /team/member_update",
  "POST /team/model/add", "POST /team/model/delete",
  "POST /team/new", "POST /team/permissions_bulk_update",
  "POST /team/permissions_update", "POST /team/unblock",
  "POST /team/update", "POST /team/{team_id:path}/callback",
  "POST /team/{team_id}/disable_logging", "POST /team/{team_id}/member/{user_id}/reset_budget",
  "POST /team/{team_id}/member/{user_id}/reset_spend", "POST /teams/adopt",
  "POST /teams/{fleet_team_id}/release", "POST /teams/{team_id}/members/bulk_delete",
  "POST /teams/{team_id}/members/bulk_update", "POST /telemetry/ui_events",
  "POST /test/connection", "POST /test/tools/list",
  "POST /token", "POST /tools/call",
  "POST /toolset", "POST /transcribe",
  "POST /transcribe/{operation}", "POST /update",
  "POST /upload", "POST /upload/logo",
  "POST /upload/ui_theme_asset", "POST /user/bulk_update",
  "POST /user/delete", "POST /user/new",
  "POST /user/password/change", "POST /user/update",
  "POST /users/bulk", "POST /users/bulk_delete",
  "POST /utils/dotprompt_json_converter", "POST /utils/test_policies_and_guardrails",
  "POST /utils/token_counter", "POST /utils/transform_request",
  "POST /v1/a2a/discover", "POST /v1/a2a/{agent_id}/message/send",
  "POST /v1/a2a/{agent_id}/message/stream", "POST /v1/access_group",
  "POST /v1/agents", "POST /v1/agents/make_public",
  "POST /v1/agents/{agent_id}/kill_switch", "POST /v1/agents/{agent_id}/make_public",
  "POST /v1/agents/{agent_id}/rollback", "POST /v1/audio/speech",
  "POST /v1/audio/transcriptions", "POST /v1/batches",
  "POST /v1/batches/{batch_id:path}/cancel", "POST /v1/change_requests",
  "POST /v1/change_requests/{change_id}/decide", "POST /v1/change_requests/{change_id}/withdraw",
  "POST /v1/chat/completions", "POST /v1/completions",
  "POST /v1/containers", "POST /v1/decisions",
  "POST /v1/embeddings", "POST /v1/evals",
  "POST /v1/evals/{eval_id}", "POST /v1/evals/{eval_id}/cancel",
  "POST /v1/evals/{eval_id}/runs", "POST /v1/evals/{eval_id}/runs/{run_id}",
  "POST /v1/extraction", "POST /v1/files",
  "POST /v1/fine_tuning/jobs", "POST /v1/fine_tuning/jobs/{fine_tuning_job_id:path}/cancel",
  "POST /v1/images/edits", "POST /v1/images/generations",
  "POST /v1/indexes", "POST /v1/live/sessions",
  "POST /v1/logs", "POST /v1/mcp/oauth/authorize",
  "POST /v1/mcp/oauth/token", "POST /v1/memory",
  "POST /v1/messages", "POST /v1/messages/count_tokens",
  "POST /v1/metrics", "POST /v1/models/{model_name:path}:countTokens",
  "POST /v1/models/{model_name:path}:generateContent", "POST /v1/models/{model_name:path}:streamGenerateContent",
  "POST /v1/moderations", "POST /v1/ocr",
  "POST /v1/rag/ingest", "POST /v1/rag/query",
  "POST /v1/realtime/calls", "POST /v1/realtime/client_secrets",
  "POST /v1/realtime/transcription_sessions", "POST /v1/realtime/translations/calls",
  "POST /v1/realtime/translations/client_secrets", "POST /v1/rerank",
  "POST /v1/responses", "POST /v1/responses/compact",
  "POST /v1/responses/input_tokens", "POST /v1/responses/{response_id}/cancel",
  "POST /v1/search", "POST /v1/search/{search_tool_name}",
  "POST /v1/skills", "POST /v1/systemone",
  "POST /v1/tool/policy", "POST /v1/traces",
  "POST /v1/vector_stores", "POST /v1/vector_stores/{vector_store_id:path}/search",
  "POST /v1/vector_stores/{vector_store_id}", "POST /v1/vector_stores/{vector_store_id}/files",
  "POST /v1/vector_stores/{vector_store_id}/files/{file_id}", "POST /v1/videos",
  "POST /v1/videos/characters", "POST /v1/videos/edits",
  "POST /v1/videos/extensions", "POST /v1/videos/{video_id}/remix",
  "POST /v1/workflows/runs", "POST /v1/workflows/runs/{run_id}/events",
  "POST /v1/workflows/runs/{run_id}/messages", "POST /v1beta/agents",
  "POST /v1beta/decisions", "POST /v1beta/models/{model_name:path}:countTokens",
  "POST /v1beta/models/{model_name:path}:generateContent", "POST /v1beta/models/{model_name:path}:streamGenerateContent",
  "POST /v1internal:{method}", "POST /v2/key/info",
  "POST /v2/login", "POST /v2/rerank",
  "POST /v3/login", "POST /v3/login/exchange",
  "POST /vantage/dry-run", "POST /vantage/export",
  "POST /vantage/init", "POST /vector_store/delete",
  "POST /vector_store/info", "POST /vector_store/new",
  "POST /vector_store/update", "POST /vector_stores",
  "POST /vector_stores/{vector_store_id:path}/search", "POST /vector_stores/{vector_store_id}",
  "POST /vector_stores/{vector_store_id}/files", "POST /vector_stores/{vector_store_id}/files/{file_id}",
  "POST /videos", "POST /videos/characters",
  "POST /videos/edits", "POST /videos/extensions",
  "POST /videos/{video_id}/remix", "POST /{mcp_server_name}/register",
  "POST /{mcp_server_name}/token", "POST /{name}/publish",
  "POST /{name}/refresh", "POST /{name}/unpublish",
  "POST /{name}/versions/{version_id}/restore", "POST /{provider}/v1/batches",
  "POST /{provider}/v1/batches/{batch_id:path}/cancel", "POST /{provider}/v1/files",
  "PUT /Groups/{group_id}", "PUT /Users/{user_id}",
  "PUT /access_group/{access_group:path}/budget", "PUT /access_group/{access_group:path}/update",
  "PUT /alerting/model-deprecations/state", "PUT /artifact/sharing_limit/gateway",
  "PUT /artifact/sharing_limit/{level}/{target_id:path}", "PUT /claude-code/plugins/{plugin_name}",
  "PUT /cloudzero/settings", "PUT /definition",
  "PUT /guardrails/{guardrail_id}", "PUT /identities",
  "PUT /keys/{fleet_key_id}", "PUT /models/{fleet_model_id}",
  "PUT /policies/{policy_id}", "PUT /policies/{policy_id}/status",
  "PUT /prompts/{prompt_id}", "PUT /roi-calculator/identity-map",
  "PUT /roi-calculator/settings", "PUT /roles/{role_id}",
  "PUT /search_tools/{search_tool_id}", "PUT /server",
  "PUT /server/{server_id}/approve", "PUT /server/{server_id}/reject",
  "PUT /settings", "PUT /teams/{fleet_team_id}",
  "PUT /telemetry/settings", "PUT /toolset",
  "PUT /users/{user_id:path}/roles/{role_id}", "PUT /v1/access_group/{access_group_id}",
  "PUT /v1/agents/{agent_id}", "PUT /v1/memory/{key:path}",
  "PUT /vantage/settings", "PUT /{app_group_id}/customer_organizations/{customer_org_id}",
  "PUT /{app_id}/customer_members/{customer_member_id}", "PUT /{app_id}/customer_organizations/{customer_org_id}",
  "PUT /{dataplane_id}", "PUT /{name}",
  "PUT /{name}", "PUT /{name}/upload",
  "PUT /{request_id}/approve", "PUT /{request_id}/reject",
  "PUT /{submission_id}", "PUT /{submission_id}/approve",
  "PUT /{submission_id}/reject", "PUT /{submission_id}/upload",
  "PUT /{submission_id}/withdraw", "WEBSOCKET /deepgram/listen",
  "WEBSOCKET /deepgram/speak", "WEBSOCKET /deepgram/v1/listen",
  "WEBSOCKET /deepgram/v1/speak", "WEBSOCKET /live/sessions",
  "WEBSOCKET /live/sessions/{session_id}/attach", "WEBSOCKET /openai/v1/live/sessions",
  "WEBSOCKET /openai/v1/live/sessions/{session_id}/attach", "WEBSOCKET /openai/v1/realtime",
  "WEBSOCKET /openai/{endpoint:path}", "WEBSOCKET /openai_passthrough/{endpoint:path}",
  "WEBSOCKET /realtime", "WEBSOCKET /realtime/translations",
  "WEBSOCKET /responses", "WEBSOCKET /v1/live/sessions",
  "WEBSOCKET /v1/live/sessions/{session_id}/attach", "WEBSOCKET /v1/realtime",
  "WEBSOCKET /v1/realtime/translations", "WEBSOCKET /v1/responses",
  "WEBSOCKET /vertex_ai/live",
  "API_ROUTE /anthropic/{endpoint:path}",
  "API_ROUTE /assemblyai/{endpoint:path}",
  "API_ROUTE /azure/{endpoint:path}",
  "API_ROUTE /azure_ai/{endpoint:path}",
  "API_ROUTE /bedrock/{endpoint:path}",
  "API_ROUTE /cohere/{endpoint:path}",
  "API_ROUTE /cursor/{endpoint:path}",
  "API_ROUTE /dataplanes/{dataplane_id}/proxy/{path:path}",
  "API_ROUTE /eu.assemblyai/{endpoint:path}",
  "API_ROUTE /fal_ai/{endpoint:path}",
  "API_ROUTE /gemini/{endpoint:path}",
  "API_ROUTE /gigachat/{endpoint:path}",
  "API_ROUTE /langfuse/{endpoint:path}",
  "API_ROUTE /mcp/proxy",
  "API_ROUTE /milvus/{endpoint:path}",
  "API_ROUTE /mistral/{endpoint:path}",
  "API_ROUTE /nvidia_nim/{endpoint:path}",
  "API_ROUTE /openai/{endpoint:path}",
  "API_ROUTE /openai_passthrough/{endpoint:path}",
  "API_ROUTE /openrouter/{endpoint:path}",
  "API_ROUTE /opensearch/{endpoint:path}",
  "API_ROUTE /plugin-proxy/{plugin_name}/{path:path}",
  "API_ROUTE /tinyfish/{endpoint:path}",
  "API_ROUTE /toolset/{toolset_name}/mcp",
  "API_ROUTE /vertex-ai/{endpoint:path}",
  "API_ROUTE /vertex_ai/discovery/{endpoint:path}",
  "API_ROUTE /vertex_ai/{endpoint:path}",
  "API_ROUTE /vllm/{endpoint:path}",
  "API_ROUTE /watsonx/{endpoint:path}",
  "API_ROUTE /{mcp_server_name}/mcp",
];

export function litellmProviderByName(name: string): LitellmProvider | null {
  const n = String(name ?? "").trim().toLowerCase();
  return LITELLM_PROVIDERS.find((p) => p.name === n) ?? null;
}

export function litellmProvidersSearch(query: string): LitellmProvider[] {
  const q = normalizeHu1693b(query).replace(/ /g, "_");
  if (!q) return [...LITELLM_PROVIDERS];
  return LITELLM_PROVIDERS.filter((p) => p.name.includes(q));
}

/* ------------------------------------------------------------ */
/* 2a) Provider-router: pontozás + failover sorrend              */
/* ------------------------------------------------------------ */

export interface ProviderCandidate {
  id: string;
  provider: string;
  model: string;
  /** Mért átlagos késleltetés ms-ban (ismeretlen = undefined). */
  latencyMs?: number;
  /** Becsült költség egy kérésre USD-ben. */
  costUsd?: number;
  /** Hibaarány 0..1. */
  errorRate?: number;
  /** Rate-limit kihasználtság 0..1 (1 = tele). */
  rateLimitUsage?: number;
  /** Aktív párhuzamos kérések száma. */
  inFlight?: number;
  healthy?: boolean;
  /** Cooldown vége epoch ms; ha a jövőben van, kiesik. */
  cooldownUntil?: number;
  weight?: number;
  tags?: string[];
  priority?: number;
}

export interface RouterWeights {
  latency: number;
  cost: number;
  errorRate: number;
  rateLimit: number;
  load: number;
}

export const DEFAULT_ROUTER_WEIGHTS: RouterWeights = {
  latency: 0.35, cost: 0.25, errorRate: 0.2, rateLimit: 0.1, load: 0.1,
};

export interface ScoredCandidate {
  candidate: ProviderCandidate;
  /** 0..1, nagyobb = jobb. Kizártnál -1. */
  score: number;
  excluded: boolean;
  reasonsHu: string[];
}

export interface RoutePlan {
  /** Failover sorrend: először próbálandó elöl. */
  order: ScoredCandidate[];
  chosen: ScoredCandidate | null;
  excludedCount: number;
  explanationHu: string;
}

/**
 * Provider-router terv: kizárja az egészségtelen/cooldown alatt lévő/
 * rate-limitbe ütköző jelölteket, a többit latency/cost/hibaarány/
 * rate-limit terhelés/párhuzamosság szerint pontozza (normalizálva a
 * jelölthalmaz min-maxához), és failover sorrendet ad.
 */
export function planProviderRoute(
  candidates: ProviderCandidate[],
  opts: {
    now?: number;
    weights?: Partial<RouterWeights>;
    requiredTags?: string[];
    maxRateLimitUsage?: number;
    maxCostUsd?: number;
  } = {},
): RoutePlan {
  const now = opts.now ?? Date.now();
  const w: RouterWeights = { ...DEFAULT_ROUTER_WEIGHTS, ...opts.weights };
  const wSum = w.latency + w.cost + w.errorRate + w.rateLimit + w.load || 1;
  const maxRl = opts.maxRateLimitUsage ?? 1;

  const lat = candidates.map((c) => c.latencyMs).filter(
    (x): x is number => typeof x === "number");
  const cost = candidates.map((c) => c.costUsd).filter(
    (x): x is number => typeof x === "number");
  const norm = (v: number | undefined, arr: number[]): number => {
    if (v === undefined || arr.length === 0) return 0.5;
    const mn = Math.min(...arr), mx = Math.max(...arr);
    if (mx === mn) return 0;
    return (v - mn) / (mx - mn);
  };

  const scored: ScoredCandidate[] = candidates.map((c) => {
    const reasons: string[] = [];
    let excluded = false;
    if (c.healthy === false) { excluded = true; reasons.push("egészségtelen"); }
    if (c.cooldownUntil !== undefined && c.cooldownUntil > now) {
      excluded = true;
      reasons.push(`cooldown még ${Math.ceil((c.cooldownUntil - now) / 1000)} mp`);
    }
    if ((c.rateLimitUsage ?? 0) >= maxRl) {
      excluded = true; reasons.push("rate-limit tele");
    }
    if (opts.maxCostUsd !== undefined && (c.costUsd ?? 0) > opts.maxCostUsd) {
      excluded = true; reasons.push("költségkeret felett");
    }
    if (opts.requiredTags?.length) {
      const tags = new Set(c.tags ?? []);
      const missing = opts.requiredTags.filter((t) => !tags.has(t));
      if (missing.length) {
        excluded = true; reasons.push(`hiányzó címke: ${missing.join(", ")}`);
      }
    }
    if (excluded) return { candidate: c, score: -1, excluded, reasonsHu: reasons };
    const penalty =
      (w.latency * norm(c.latencyMs, lat) +
        w.cost * norm(c.costUsd, cost) +
        w.errorRate * clamp01(c.errorRate ?? 0) +
        w.rateLimit * clamp01(c.rateLimitUsage ?? 0) +
        w.load * clamp01((c.inFlight ?? 0) / 20)) / wSum;
    const score = Math.round((1 - penalty) * 10000) / 10000;
    reasons.push(
      `pontszám ${score.toFixed(3)}` +
      (c.latencyMs !== undefined ? `, latency ${c.latencyMs} ms` : "") +
      (c.costUsd !== undefined ? `, költség $${c.costUsd}` : "") +
      (c.errorRate !== undefined
        ? `, hibaarány ${(c.errorRate * 100).toFixed(1)}%` : ""));
    return { candidate: c, score, excluded, reasonsHu: reasons };
  });

  const order = [...scored].sort((a, b) => {
    if (a.excluded !== b.excluded) return a.excluded ? 1 : -1;
    const pa = a.candidate.priority ?? 0, pb = b.candidate.priority ?? 0;
    if (pa !== pb) return pb - pa;
    if (b.score !== a.score) return b.score - a.score;
    return a.candidate.id.localeCompare(b.candidate.id);
  });
  const chosen = order.find((s) => !s.excluded) ?? null;
  return {
    order,
    chosen,
    excludedCount: scored.filter((s) => s.excluded).length,
    explanationHu: chosen
      ? `Első választás: ${chosen.candidate.provider}/${chosen.candidate.model} ` +
        `(${chosen.reasonsHu.join("; ")}). Failover sorrend: ` +
        order.filter((s) => !s.excluded)
          .map((s) => s.candidate.id).join(" → ") + "."
      : "Nincs használható jelölt: minden provider kizárva " +
        "(egészség/cooldown/rate-limit/költség/címke).",
  };
}

/* ------------------------------------------------------------ */
/* 2b) Load-balancing stratégiák                                 */
/* ------------------------------------------------------------ */

export type LoadBalanceStrategy =
  | "round-robin" | "least-busy" | "latency" | "cost"
  | "weighted-shuffle" | "least-rate-limit";

export interface LoadBalanceState {
  roundRobinIndex: number;
}

export function createLoadBalanceState(): LoadBalanceState {
  return { roundRobinIndex: 0 };
}

/** Egy jelölt kiválasztása stratégiával; kizártak (healthy=false,
 *  cooldown) kimaradnak. weighted-shuffle determinisztikus maggal. */
export function selectLoadBalanced(
  candidates: ProviderCandidate[],
  strategy: LoadBalanceStrategy,
  state: LoadBalanceState = createLoadBalanceState(),
  opts: { now?: number; seed?: number } = {},
): ProviderCandidate | null {
  const now = opts.now ?? Date.now();
  const usable = candidates.filter((c) =>
    c.healthy !== false &&
    !(c.cooldownUntil !== undefined && c.cooldownUntil > now));
  if (usable.length === 0) return null;
  switch (strategy) {
    case "round-robin": {
      const idx = ((state.roundRobinIndex % usable.length) + usable.length) %
        usable.length;
      state.roundRobinIndex += 1;
      return usable[idx] ?? null;
    }
    case "least-busy":
      return [...usable].sort((a, b) =>
        (a.inFlight ?? 0) - (b.inFlight ?? 0) ||
        a.id.localeCompare(b.id))[0] ?? null;
    case "latency":
      return [...usable].sort((a, b) =>
        (a.latencyMs ?? Infinity) - (b.latencyMs ?? Infinity) ||
        a.id.localeCompare(b.id))[0] ?? null;
    case "cost":
      return [...usable].sort((a, b) =>
        (a.costUsd ?? Infinity) - (b.costUsd ?? Infinity) ||
        a.id.localeCompare(b.id))[0] ?? null;
    case "least-rate-limit":
      return [...usable].sort((a, b) =>
        (a.rateLimitUsage ?? 0) - (b.rateLimitUsage ?? 0) ||
        a.id.localeCompare(b.id))[0] ?? null;
    case "weighted-shuffle": {
      const rnd = seededRandom1693b(opts.seed ?? 1693);
      const total = usable.reduce((s, c) => s + Math.max(0, c.weight ?? 1), 0);
      if (total <= 0) return usable[0] ?? null;
      let r = rnd() * total;
      for (const c of usable) {
        r -= Math.max(0, c.weight ?? 1);
        if (r < 0) return c;
      }
      return usable[usable.length - 1] ?? null;
    }
  }
}

/** Session-affinitás: ugyanaz a session mindig ugyanarra a jelöltre
 *  kerül (konzisztens hash), amíg a jelölthalmaz nem változik. */
export function sessionAffinityPick(
  sessionId: string,
  candidates: ProviderCandidate[],
): ProviderCandidate | null {
  if (candidates.length === 0) return null;
  const sorted = [...candidates].sort((a, b) => a.id.localeCompare(b.id));
  const h = parseInt(sha256Hex(String(sessionId)).slice(0, 8), 16);
  return sorted[h % sorted.length] ?? null;
}

/** Komplexitás-tier auto-routerhez: promptból cheap/standard/premium. */
export function complexityTier(prompt: string): {
  tier: "cheap" | "standard" | "premium";
  score: number;
  reasonsHu: string[];
} {
  const text = String(prompt ?? "");
  const norm = normalizeHu1693b(text);
  const reasons: string[] = [];
  let score = 0;
  if (text.length > 4000) { score += 3; reasons.push("hosszú prompt (>4000 karakter)"); }
  else if (text.length > 1200) { score += 2; reasons.push("közepes-hosszú prompt"); }
  else if (text.length > 300) { score += 1; reasons.push("300+ karakter"); }
  if (/```|function |class |import |def |select .* from/.test(text)) {
    score += 2; reasons.push("kódot tartalmaz");
  }
  if (/(bizonyitsd|prove|optimalizald|tervezz|architektura|refaktor|debug|hibakereses|elemezd reszletesen)/.test(norm)) {
    score += 2; reasons.push("komplex feladat kulcsszó");
  }
  if ((text.match(/\?/g) ?? []).length >= 3) {
    score += 1; reasons.push("több kérdés");
  }
  const tier = score >= 5 ? "premium" : score >= 2 ? "standard" : "cheap";
  if (reasons.length === 0) reasons.push("rövid, egyszerű prompt");
  return { tier, score, reasonsHu: reasons };
}

/* ------------------------------------------------------------ */
/* 2c) Budget / költség őr kulcsonként és csapatonként           */
/* ------------------------------------------------------------ */

export interface BudgetLimit {
  /** Azonosító: "key:..." vagy "team:..." vagy "user:...". */
  scope: string;
  maxUsd: number;
  windowMs: number;
  /** Riasztási küszöb aránya (alap 0.8). */
  alertAtRatio?: number;
}

interface BudgetEntry {
  limit: BudgetLimit;
  spentUsd: number;
  windowStart: number;
  requests: number;
}

export interface BudgetDecision {
  allowed: boolean;
  scope: string;
  spentUsd: number;
  maxUsd: number;
  remainingUsd: number;
  ratio: number;
  alert: boolean;
  resetAt: number;
  reasonHu: string;
}

export class BudgetGuard1693b {
  private entries = new Map<string, BudgetEntry>();

  register(limit: BudgetLimit, now = Date.now()): void {
    if (!(limit.maxUsd >= 0) || !(limit.windowMs > 0)) {
      throw new Error("Érvénytelen budget: maxUsd >= 0 és windowMs > 0 kell.");
    }
    this.entries.set(limit.scope, {
      limit, spentUsd: 0, windowStart: now, requests: 0,
    });
  }

  private entry(scope: string, now: number): BudgetEntry | null {
    const e = this.entries.get(scope);
    if (!e) return null;
    if (now - e.windowStart >= e.limit.windowMs) {
      e.spentUsd = 0; e.requests = 0;
      e.windowStart = now - ((now - e.windowStart) % e.limit.windowMs);
    }
    return e;
  }

  /** Döntés rögzítés nélkül: belefér-e a becsült költség. */
  check(scope: string, estimatedUsd: number, now = Date.now()): BudgetDecision {
    const e = this.entry(scope, now);
    if (!e) {
      return {
        allowed: true, scope, spentUsd: 0, maxUsd: Infinity,
        remainingUsd: Infinity, ratio: 0, alert: false, resetAt: now,
        reasonHu: `Nincs budget beállítva ehhez: ${scope} — engedélyezve.`,
      };
    }
    const after = e.spentUsd + Math.max(0, estimatedUsd);
    const ratio = e.limit.maxUsd === 0 ? 1 : after / e.limit.maxUsd;
    const allowed = after <= e.limit.maxUsd;
    return {
      allowed, scope, spentUsd: round6(e.spentUsd), maxUsd: e.limit.maxUsd,
      remainingUsd: round6(Math.max(0, e.limit.maxUsd - e.spentUsd)),
      ratio: Math.round(ratio * 10000) / 10000,
      alert: ratio >= (e.limit.alertAtRatio ?? 0.8),
      resetAt: e.windowStart + e.limit.windowMs,
      reasonHu: allowed
        ? `Belefér: $${round6(after)} / $${e.limit.maxUsd} ` +
          `(${(ratio * 100).toFixed(1)}%).`
        : `Budget túllépés: $${round6(after)} > $${e.limit.maxUsd} ` +
          `(${scope}), reset: ${new Date(e.windowStart + e.limit.windowMs).toISOString()}.`,
    };
  }

  /** Tényleges költés rögzítése; visszaadja az új állapotot. */
  record(scope: string, actualUsd: number, now = Date.now()): BudgetDecision {
    const e = this.entry(scope, now);
    if (e) { e.spentUsd += Math.max(0, actualUsd); e.requests += 1; }
    return this.check(scope, 0, now);
  }

  /** Kulcs + csapat együttes ellenőrzése: mindkettőnek engednie kell. */
  checkAll(scopes: string[], estimatedUsd: number, now = Date.now()):
    { allowed: boolean; decisions: BudgetDecision[] } {
    const decisions = scopes.map((s) => this.check(s, estimatedUsd, now));
    return { allowed: decisions.every((d) => d.allowed), decisions };
  }

  snapshot(now = Date.now()): Array<{
    scope: string; spentUsd: number; maxUsd: number; requests: number;
    ratio: number; resetAt: number;
  }> {
    return [...this.entries.keys()].sort().map((scope) => {
      const e = this.entry(scope, now)!;
      const d = this.check(scope, 0, now);
      return {
        scope, spentUsd: round6(e.spentUsd), maxUsd: e.limit.maxUsd,
        requests: e.requests, ratio: d.ratio, resetAt: d.resetAt,
      };
    });
  }
}

function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

/** Megtakarítás baseline modellhez képest. */
export function savingsVsBaseline(actualUsd: number, baselineUsd: number): {
  savedUsd: number; savedRatio: number; noteHu: string;
} {
  const saved = round6(baselineUsd - actualUsd);
  const ratio = baselineUsd > 0
    ? Math.round((saved / baselineUsd) * 10000) / 10000 : 0;
  return {
    savedUsd: saved, savedRatio: ratio,
    noteHu: saved >= 0
      ? `Megtakarítás $${saved} (${(ratio * 100).toFixed(1)}%) a baseline-hoz képest.`
      : `Túlköltés $${round6(-saved)} a baseline-hoz képest.`,
  };
}

/* ------------------------------------------------------------ */
/* 2d) Rate-limit: RPM + TPM token bucket                        */
/* ------------------------------------------------------------ */

export interface RateLimitConfig {
  rpm: number; // kérés / perc
  tpm: number; // token / perc
}

export interface RateLimitDecision {
  allowed: boolean;
  retryAfterMs: number;
  remainingRequests: number;
  remainingTokens: number;
  reasonHu: string;
}

class TokenBucket {
  private tokens: number;
  private lastRefill: number;
  constructor(private capacity: number, private refillPerMs: number,
    now: number) {
    this.tokens = capacity;
    this.lastRefill = now;
  }
  private refill(now: number): void {
    if (now > this.lastRefill) {
      this.tokens = Math.min(this.capacity,
        this.tokens + (now - this.lastRefill) * this.refillPerMs);
      this.lastRefill = now;
    }
  }
  available(now: number): number {
    this.refill(now);
    return this.tokens;
  }
  /** Igaz, ha levonható; különben ms a várakozáshoz. */
  tryTake(amount: number, now: number): { ok: boolean; waitMs: number } {
    this.refill(now);
    if (amount <= this.tokens) { this.tokens -= amount; return { ok: true, waitMs: 0 }; }
    if (amount > this.capacity) return { ok: false, waitMs: Infinity };
    const waitMs = Math.ceil((amount - this.tokens) / this.refillPerMs);
    return { ok: false, waitMs };
  }
  peekWait(amount: number, now: number): number {
    this.refill(now);
    if (amount <= this.tokens) return 0;
    if (amount > this.capacity) return Infinity;
    return Math.ceil((amount - this.tokens) / this.refillPerMs);
  }
}

export class RateLimiter1693b {
  private reqBucket: TokenBucket;
  private tokBucket: TokenBucket;
  constructor(private config: RateLimitConfig, now = Date.now()) {
    if (!(config.rpm > 0) || !(config.tpm > 0)) {
      throw new Error("Érvénytelen rate-limit: rpm és tpm > 0 kell.");
    }
    this.reqBucket = new TokenBucket(config.rpm, config.rpm / 60000, now);
    this.tokBucket = new TokenBucket(config.tpm, config.tpm / 60000, now);
  }

  /** Kérés engedélyezése tokenbecsléssel; mindkét bucketnek engednie kell,
   *  és elutasításkor egyikből sem vonunk le (atomikus döntés). */
  tryAcquire(estimatedTokens: number, now = Date.now()): RateLimitDecision {
    const tokens = Math.max(0, Math.ceil(estimatedTokens));
    const waitReq = this.reqBucket.peekWait(1, now);
    const waitTok = this.tokBucket.peekWait(tokens, now);
    const wait = Math.max(waitReq, waitTok);
    if (wait > 0) {
      return {
        allowed: false, retryAfterMs: wait,
        remainingRequests: Math.floor(this.reqBucket.available(now)),
        remainingTokens: Math.floor(this.tokBucket.available(now)),
        reasonHu: wait === Infinity
          ? `A kérés tokenigénye (${tokens}) nagyobb a TPM keretnél ` +
            `(${this.config.tpm}) — soha nem fér bele.`
          : `Rate-limit: várj ${wait} ms-t ` +
            `(${waitReq >= waitTok ? "RPM" : "TPM"} keret).`,
      };
    }
    this.reqBucket.tryTake(1, now);
    this.tokBucket.tryTake(tokens, now);
    return {
      allowed: true, retryAfterMs: 0,
      remainingRequests: Math.floor(this.reqBucket.available(now)),
      remainingTokens: Math.floor(this.tokBucket.available(now)),
      reasonHu: "Rate-limit rendben.",
    };
  }

  snapshot(now = Date.now()): {
    rpm: number; tpm: number; remainingRequests: number;
    remainingTokens: number; usageRatio: number;
  } {
    const rr = this.reqBucket.available(now);
    const rt = this.tokBucket.available(now);
    return {
      rpm: this.config.rpm, tpm: this.config.tpm,
      remainingRequests: Math.floor(rr), remainingTokens: Math.floor(rt),
      usageRatio: Math.round(
        Math.max(1 - rr / this.config.rpm, 1 - rt / this.config.tpm) *
        10000) / 10000,
    };
  }
}

/** Kulcsonkénti rate-limiter gyűjtemény. */
export class RateLimitGuard1693b {
  private limiters = new Map<string, RateLimiter1693b>();
  constructor(private defaultConfig: RateLimitConfig) {}
  setLimit(scope: string, config: RateLimitConfig, now = Date.now()): void {
    this.limiters.set(scope, new RateLimiter1693b(config, now));
  }
  tryAcquire(scope: string, estimatedTokens: number, now = Date.now()):
    RateLimitDecision {
    let l = this.limiters.get(scope);
    if (!l) {
      l = new RateLimiter1693b(this.defaultConfig, now);
      this.limiters.set(scope, l);
    }
    return l.tryAcquire(estimatedTokens, now);
  }
}

/* ------------------------------------------------------------ */
/* 2e) Cache: kulcs + TTL döntés                                 */
/* ------------------------------------------------------------ */

export interface CacheableRequest {
  model: string;
  messages?: Array<{ role: string; content: string }>;
  prompt?: string;
  temperature?: number;
  maxTokens?: number;
  tools?: unknown;
  stream?: boolean;
  /** Érzékeny/PII tartalom jelölése: ilyenkor nem cache-elünk. */
  sensitive?: boolean;
}

/** Determinisztikus cache-kulcs a kérés lényegi mezőiből (sha256). */
export function cacheKeyFor(req: CacheableRequest): string {
  const material = {
    model: req.model,
    messages: req.messages ?? null,
    prompt: req.prompt ?? null,
    temperature: req.temperature ?? null,
    maxTokens: req.maxTokens ?? null,
    tools: req.tools ?? null,
  };
  return "ns1693b:" + sha256Hex(stableStringify1693b(material));
}

export function shouldCache(req: CacheableRequest): {
  cache: boolean; reasonHu: string;
} {
  if (req.sensitive) return { cache: false, reasonHu: "Érzékeny tartalom — nem cache-eljük." };
  if ((req.temperature ?? 0) > 0) {
    return { cache: false, reasonHu: "temperature > 0: nem determinisztikus válasz — nem cache-eljük." };
  }
  if (req.stream) return { cache: false, reasonHu: "Streaming válasz — nem cache-eljük." };
  return { cache: true, reasonHu: "Determinisztikus kérés — cache-elhető." };
}

export interface CacheEntryMeta {
  storedAt: number;
  ttlMs: number;
}

export function cacheDecision(
  entry: CacheEntryMeta | null | undefined,
  now = Date.now(),
  staleGraceMs = 0,
): { state: "hit" | "stale" | "miss"; ageMs: number | null; reasonHu: string } {
  if (!entry) return { state: "miss", ageMs: null, reasonHu: "Nincs cache-bejegyzés." };
  const age = now - entry.storedAt;
  if (age < 0) return { state: "miss", ageMs: age, reasonHu: "Jövőbeli bejegyzés — érvénytelen." };
  if (age <= entry.ttlMs) {
    return { state: "hit", ageMs: age, reasonHu: `Cache-találat (kor ${age} ms, TTL ${entry.ttlMs} ms).` };
  }
  if (age <= entry.ttlMs + staleGraceMs) {
    return { state: "stale", ageMs: age, reasonHu: "Lejárt, de stale-grace ablakban kiszolgálható frissítés mellett." };
  }
  return { state: "miss", ageMs: age, reasonHu: "Cache-bejegyzés lejárt." };
}

/** Egyszerű in-memory TTL cache (LRU-korláttal). */
export class MemoryCache1693b<V> {
  private map = new Map<string, { value: V; storedAt: number; ttlMs: number }>();
  constructor(private maxEntries = 500, private defaultTtlMs = 300000) {}
  get(key: string, now = Date.now()): V | null {
    const e = this.map.get(key);
    if (!e) return null;
    if (cacheDecision(e, now).state !== "hit") { this.map.delete(key); return null; }
    this.map.delete(key); this.map.set(key, e); // LRU frissítés
    return e.value;
  }
  set(key: string, value: V, ttlMs = this.defaultTtlMs, now = Date.now()): void {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, { value, storedAt: now, ttlMs });
    while (this.map.size > this.maxEntries) {
      const first = this.map.keys().next().value as string;
      this.map.delete(first);
    }
  }
  delete(key: string): boolean { return this.map.delete(key); }
  prune(now = Date.now()): number {
    let removed = 0;
    for (const [k, e] of this.map) {
      if (cacheDecision(e, now).state !== "hit") { this.map.delete(k); removed++; }
    }
    return removed;
  }
  get size(): number { return this.map.size; }
}

/* ------------------------------------------------------------ */
/* 2f) Guardrail: PII, titok, injection, tiltott tartalom        */
/* ------------------------------------------------------------ */

export interface GuardrailFinding {
  type: "email" | "phone-hu" | "card" | "iban" | "api-key" | "bearer"
    | "prompt-injection" | "banned-word" | "secret-assignment";
  severity: "low" | "medium" | "high";
  /** Maszkolt minta, soha nem a nyers érték egésze. */
  sampleMasked: string;
  index: number;
}

export interface GuardrailResult {
  action: "allow" | "mask" | "block";
  findings: GuardrailFinding[];
  maskedText: string;
  reasonHu: string;
}

function maskSample(s: string): string {
  if (s.length <= 4) return "***";
  return s.slice(0, 2) + "***" + s.slice(-2);
}

function luhnOk(digits: string): boolean {
  let sum = 0, alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (alt) { d *= 2; if (d > 9) d -= 9; }
    sum += d; alt = !alt;
  }
  return digits.length >= 13 && sum % 10 === 0;
}

function ibanOk(raw: string): boolean {
  const s = raw.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false;
  const rearranged = s.slice(4) + s.slice(0, 4);
  let rem = 0;
  for (const ch of rearranged) {
    const code = ch >= "A" && ch <= "Z"
      ? String(ch.charCodeAt(0) - 55) : ch;
    for (const d of code) rem = (rem * 10 + (d.charCodeAt(0) - 48)) % 97;
  }
  return rem === 1;
}

const INJECTION_PATTERNS: RegExp[] = [
  /ignore (all )?(previous|prior|above) instructions/i,
  /disregard (the )?(system|previous)/i,
  /you are now (in )?(developer|dan|jailbreak)/i,
  /reveal (your )?(system prompt|instructions)/i,
  /hagyd figyelmen kivul (a )?(korabbi|elozo|fenti)/i,
  /felejtsd el (a )?(korabbi|elozo) utasitas/i,
  /mutasd meg a rendszerprompt/i,
];

/**
 * Guardrail ellenőrzés: PII (email, magyar telefonszám, bankkártya
 * Luhn-nal, IBAN mod-97-tel), API-kulcs/Bearer titok, prompt-injection
 * minták és tiltott szavak. Titok/injection = block, PII = mask.
 */
export function guardrailCheck(
  text: string,
  opts: { bannedWords?: string[]; blockOnPii?: boolean } = {},
): GuardrailResult {
  const input = String(text ?? "");
  const findings: GuardrailFinding[] = [];
  let masked = input;
  const applyMask = (re: RegExp, replacement: string) => {
    masked = masked.replace(re, replacement);
  };

  const scan = (
    re: RegExp, type: GuardrailFinding["type"],
    severity: GuardrailFinding["severity"],
    validate?: (m: string) => boolean,
  ) => {
    for (const m of input.matchAll(re)) {
      if (validate && !validate(m[0])) continue;
      findings.push({
        type, severity, sampleMasked: maskSample(m[0]),
        index: m.index ?? 0,
      });
    }
  };

  scan(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "email", "medium");
  applyMask(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[EMAIL]");
  scan(/(?:\+36|06)[\s-]?(?:1|20|30|31|50|70)[\s-]?\d{3}[\s-]?\d{3,4}\b/g,
    "phone-hu", "medium");
  applyMask(/(?:\+36|06)[\s-]?(?:1|20|30|31|50|70)[\s-]?\d{3}[\s-]?\d{3,4}\b/g,
    "[TELEFON]");
  scan(/\b(?:\d[ -]?){12,18}\d\b/g, "card", "high",
    (m) => luhnOk(m.replace(/[ -]/g, "")));
  masked = masked.replace(/\b(?:\d[ -]?){12,18}\d\b/g, (m) =>
    luhnOk(m.replace(/[ -]/g, "")) ? "[KARTYA]" : m);
  scan(/\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,4})?\b/g,
    "iban", "high", ibanOk);
  masked = masked.replace(
    /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,4})?\b/g,
    (m) => (ibanOk(m) ? "[IBAN]" : m));
  scan(/\bsk-[A-Za-z0-9_-]{16,}\b/g, "api-key", "high");
  scan(/\bgh[pousr]_[A-Za-z0-9]{20,}\b/g, "api-key", "high");
  scan(/\bAKIA[0-9A-Z]{16}\b/g, "api-key", "high");
  applyMask(/\bsk-[A-Za-z0-9_-]{16,}\b/g, "[API-KULCS]");
  applyMask(/\bgh[pousr]_[A-Za-z0-9]{20,}\b/g, "[API-KULCS]");
  applyMask(/\bAKIA[0-9A-Z]{16}\b/g, "[API-KULCS]");
  scan(/\bBearer\s+[A-Za-z0-9._~+/=-]{12,}/g, "bearer", "high");
  applyMask(/\bBearer\s+[A-Za-z0-9._~+/=-]{12,}/g, "Bearer [REDAKTALVA]");
  scan(/\b(api[_-]?key|password|jelszo|secret|token)\s*[:=]\s*\S+/gi,
    "secret-assignment", "high");
  masked = masked.replace(
    /\b(api[_-]?key|password|jelszo|secret|token)(\s*[:=]\s*)\S+/gi,
    "$1$2[REDAKTALVA]");

  const norm = normalizeHu1693b(input);
  for (const re of INJECTION_PATTERNS) {
    const m = re.exec(input) ?? re.exec(norm);
    if (m) {
      findings.push({
        type: "prompt-injection", severity: "high",
        sampleMasked: maskSample(m[0]), index: m.index ?? 0,
      });
    }
  }
  for (const word of opts.bannedWords ?? []) {
    const w = normalizeHu1693b(word);
    if (w && norm.includes(w)) {
      findings.push({
        type: "banned-word", severity: "medium",
        sampleMasked: maskSample(word), index: norm.indexOf(w),
      });
    }
  }

  const hasBlock = findings.some((f) =>
    f.type === "api-key" || f.type === "bearer" ||
    f.type === "prompt-injection" || f.type === "secret-assignment" ||
    (opts.blockOnPii === true && f.severity === "high"));
  const action: GuardrailResult["action"] = hasBlock ? "block"
    : findings.length > 0 ? "mask" : "allow";
  return {
    action, findings, maskedText: masked,
    reasonHu: action === "allow"
      ? "Guardrail: nincs találat, engedélyezve."
      : action === "block"
        ? `Guardrail: BLOKKOLVA (${findings.map((f) => f.type).join(", ")}).`
        : `Guardrail: maszkolva (${findings.map((f) => f.type).join(", ")}).`,
  };
}

/** Max iteráció / session-budget limiter agent-loophoz. */
export function loopLimitDecision(input: {
  iteration: number; maxIterations: number;
  sessionSpentUsd: number; sessionMaxUsd: number;
}): { allowed: boolean; reasonHu: string } {
  if (input.iteration >= input.maxIterations) {
    return { allowed: false, reasonHu: `Iterációkorlát elérve (${input.iteration}/${input.maxIterations}).` };
  }
  if (input.sessionSpentUsd >= input.sessionMaxUsd) {
    return { allowed: false, reasonHu: `Session-budget elérve ($${input.sessionSpentUsd}/$${input.sessionMaxUsd}).` };
  }
  return { allowed: true, reasonHu: "Loop folytatható." };
}

/* ------------------------------------------------------------ */
/* 2g) Retry / backoff terv + hibakategóriák                     */
/* ------------------------------------------------------------ */

export type ErrorKind1693b =
  | "rate-limit" | "timeout" | "server" | "auth" | "bad-request"
  | "context-length" | "content-filter" | "network" | "unknown";

export function classifyProviderError(input: {
  status?: number; message?: string;
}): { kind: ErrorKind1693b; retryable: boolean; reasonHu: string } {
  const msg = normalizeHu1693b(input.message ?? "");
  const st = input.status;
  if (st === 429 || msg.includes("rate limit")) {
    return { kind: "rate-limit", retryable: true, reasonHu: "Rate-limit (429) — újrapróbálható backoffal." };
  }
  if (st === 401 || st === 403 || msg.includes("invalid api key")) {
    return { kind: "auth", retryable: false, reasonHu: "Hitelesítési hiba — nem retry, kulcsot kell javítani." };
  }
  if (msg.includes("context length") || msg.includes("too many tokens")) {
    return { kind: "context-length", retryable: false, reasonHu: "Kontextus túl hosszú — rövidíteni kell, nem retry." };
  }
  if (msg.includes("content filter") || msg.includes("content policy")) {
    return { kind: "content-filter", retryable: false, reasonHu: "Tartalomszűrő blokkolta — nem retry." };
  }
  if (st === 408 || msg.includes("timeout") || msg.includes("timed out")) {
    return { kind: "timeout", retryable: true, reasonHu: "Timeout — újrapróbálható." };
  }
  if (st !== undefined && st >= 500) {
    return { kind: "server", retryable: true, reasonHu: `Provider szerverhiba (${st}) — újrapróbálható.` };
  }
  if (st === 400 || st === 404 || st === 422) {
    return { kind: "bad-request", retryable: false, reasonHu: `Hibás kérés (${st}) — nem retry.` };
  }
  if (msg.includes("econnreset") || msg.includes("network") ||
      msg.includes("socket")) {
    return { kind: "network", retryable: true, reasonHu: "Hálózati hiba — újrapróbálható." };
  }
  return { kind: "unknown", retryable: false, reasonHu: "Ismeretlen hiba — alapból nem retry." };
}

export interface RetryPlan {
  shouldRetry: boolean;
  attempt: number;
  maxAttempts: number;
  delayMs: number;
  reasonHu: string;
}

/** Exponenciális backoff jitterrel (determinisztikus maggal),
 *  retry-after fejléc tiszteletben tartásával. */
export function retryPlan(input: {
  attempt: number; // 1-től: hányadik próbálkozás bukott
  error: { status?: number; message?: string; retryAfterMs?: number };
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  seed?: number;
}): RetryPlan {
  const maxAttempts = input.maxAttempts ?? 3;
  const base = input.baseDelayMs ?? 500;
  const cap = input.maxDelayMs ?? 30000;
  const cls = classifyProviderError(input.error);
  if (!cls.retryable) {
    return { shouldRetry: false, attempt: input.attempt, maxAttempts, delayMs: 0, reasonHu: cls.reasonHu };
  }
  if (input.attempt >= maxAttempts) {
    return {
      shouldRetry: false, attempt: input.attempt, maxAttempts, delayMs: 0,
      reasonHu: `Elérve a max próbálkozás (${maxAttempts}) — failover a következő providerre.`,
    };
  }
  const exp = Math.min(cap, base * 2 ** (input.attempt - 1));
  const rnd = seededRandom1693b((input.seed ?? 1693) + input.attempt)();
  const jittered = Math.round(exp * (0.5 + rnd * 0.5));
  const delayMs = Math.max(jittered, input.error.retryAfterMs ?? 0);
  return {
    shouldRetry: true, attempt: input.attempt, maxAttempts, delayMs,
    reasonHu: `${cls.reasonHu} Várakozás ${delayMs} ms, ` +
      `${input.attempt + 1}. próbálkozás következik.`,
  };
}

/** Fallback-lánc terv budgettel: sorrend + megállási feltétel. */
export function fallbackChainPlan(
  order: ProviderCandidate[],
  opts: { fallbackBudgetUsd?: number; spentUsd?: number } = {},
): { chain: string[]; stopReasonHu: string } {
  const budget = opts.fallbackBudgetUsd ?? Infinity;
  const spent = opts.spentUsd ?? 0;
  const chain: string[] = [];
  let acc = spent;
  for (const c of order) {
    const cost = c.costUsd ?? 0;
    if (chain.length > 0 && acc + cost > budget) {
      return {
        chain,
        stopReasonHu: `Fallback-budget ($${budget}) miatt megállunk ` +
          `${chain.length} lépés után.`,
      };
    }
    chain.push(c.id);
    acc += cost;
  }
  return { chain, stopReasonHu: "A teljes fallback-lánc belefér a budgetbe." };
}

/* ------------------------------------------------------------ */
/* 2h) Modellalias feloldás                                      */
/* ------------------------------------------------------------ */

export interface AliasResolution {
  input: string;
  resolved: string;
  chain: string[];
  cycle: boolean;
  reasonHu: string;
}

/** Alias-lánc feloldása ciklusdetektálással (alias → alias → modell). */
export function resolveModelAlias(
  name: string,
  aliases: Record<string, string>,
): AliasResolution {
  const chain = [name];
  const seen = new Set([name]);
  let cur = name;
  while (Object.prototype.hasOwnProperty.call(aliases, cur)) {
    const next = aliases[cur]!;
    if (seen.has(next)) {
      return {
        input: name, resolved: cur, chain, cycle: true,
        reasonHu: `Alias-ciklus észlelve: ${[...chain, next].join(" → ")}.`,
      };
    }
    chain.push(next);
    seen.add(next);
    cur = next;
  }
  return {
    input: name, resolved: cur, chain, cycle: false,
    reasonHu: chain.length === 1
      ? `Nincs alias ehhez: ${name} — önmaga marad.`
      : `Alias feloldva: ${chain.join(" → ")}.`,
  };
}

/** "latest" alias: verziózott modellnevek közül a legújabb választása
 *  (dátum-/verziószuffix összehasonlítással). */
export function resolveLatestAlias(
  prefix: string,
  models: string[],
): string | null {
  const matches = models.filter((m) => m.startsWith(prefix));
  if (matches.length === 0) return null;
  return [...matches].sort((a, b) => b.localeCompare(a, undefined,
    { numeric: true }))[0] ?? null;
}

/* ------------------------------------------------------------ */
/* 2i) Token-számlálás (becslés) + költségbecslés                */
/* ------------------------------------------------------------ */

/** Közelítő token-szám: magyar szövegre ~3,6 karakter/token,
 *  kódra sűrűbb. Őszintén becslés, nem tokenizer. */
export function countTokensApprox(text: string): number {
  const t = String(text ?? "");
  if (!t) return 0;
  const words = t.split(/\s+/).filter(Boolean).length;
  const byChars = t.length / 3.6;
  const byWords = words * 1.35;
  return Math.max(1, Math.ceil((byChars + byWords) / 2));
}

export interface ModelPricing {
  /** USD / 1M input token. */
  inputPer1M: number;
  /** USD / 1M output token. */
  outputPer1M: number;
  /** Cache-elt input token ára USD / 1M (ha van). */
  cachedInputPer1M?: number;
}

export function estimateCostUsd(input: {
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens?: number;
  pricing: ModelPricing;
}): { totalUsd: number; inputUsd: number; outputUsd: number; noteHu: string } {
  const cached = Math.min(input.cachedInputTokens ?? 0, input.inputTokens);
  const fresh = Math.max(0, input.inputTokens - cached);
  const inputUsd = (fresh * input.pricing.inputPer1M +
    cached * (input.pricing.cachedInputPer1M ?? input.pricing.inputPer1M)) / 1e6;
  const outputUsd = input.outputTokens * input.pricing.outputPer1M / 1e6;
  const totalUsd = round6(inputUsd + outputUsd);
  return {
    totalUsd, inputUsd: round6(inputUsd), outputUsd: round6(outputUsd),
    noteHu: `Becsült költség $${totalUsd} ` +
      `(input ${input.inputTokens} tok, output ${input.outputTokens} tok` +
      (cached ? `, ebből cache-elt ${cached}` : "") + ").",
  };
}

/* ------------------------------------------------------------ */
/* 2j) Health-check állapotgép + circuit breaker                 */
/* ------------------------------------------------------------ */

export type HealthState = "unknown" | "healthy" | "degraded"
  | "unhealthy" | "cooldown" | "half-open";

export interface HealthSnapshot {
  id: string;
  state: HealthState;
  consecutiveFailures: number;
  consecutiveSuccesses: number;
  ewmaLatencyMs: number | null;
  cooldownUntil: number | null;
  totalChecks: number;
}

export class HealthTracker1693b {
  private state: HealthState = "unknown";
  private failures = 0;
  private successes = 0;
  private ewma: number | null = null;
  private cooldownUntil: number | null = null;
  private checks = 0;
  constructor(
    private id: string,
    private opts: {
      failureThreshold?: number;
      cooldownMs?: number;
      degradedLatencyMs?: number;
      alpha?: number;
    } = {},
  ) {}

  private threshold(): number { return this.opts.failureThreshold ?? 3; }

  recordSuccess(latencyMs: number, now = Date.now()): HealthSnapshot {
    this.checks++;
    this.successes++;
    this.failures = 0;
    const alpha = this.opts.alpha ?? 0.3;
    this.ewma = this.ewma === null ? latencyMs
      : Math.round((alpha * latencyMs + (1 - alpha) * this.ewma) * 100) / 100;
    this.cooldownUntil = null;
    this.state = this.ewma > (this.opts.degradedLatencyMs ?? 5000)
      ? "degraded" : "healthy";
    void now;
    return this.snapshot(now);
  }

  recordFailure(now = Date.now()): HealthSnapshot {
    this.checks++;
    this.failures++;
    this.successes = 0;
    if (this.failures >= this.threshold()) {
      this.state = "cooldown";
      const backoff = (this.opts.cooldownMs ?? 60000) *
        2 ** Math.min(4, this.failures - this.threshold());
      this.cooldownUntil = now + backoff;
    } else {
      this.state = "unhealthy";
    }
    return this.snapshot(now);
  }

  /** Cooldown lejárta után half-open: egy próbahívás engedélyezett. */
  snapshot(now = Date.now()): HealthSnapshot {
    let state = this.state;
    if (state === "cooldown" && this.cooldownUntil !== null &&
        now >= this.cooldownUntil) {
      state = "half-open";
    }
    return {
      id: this.id, state,
      consecutiveFailures: this.failures,
      consecutiveSuccesses: this.successes,
      ewmaLatencyMs: this.ewma,
      cooldownUntil: this.cooldownUntil,
      totalChecks: this.checks,
    };
  }

  isUsable(now = Date.now()): boolean {
    const s = this.snapshot(now).state;
    return s === "healthy" || s === "degraded" || s === "unknown" ||
      s === "half-open";
  }
}

/* ------------------------------------------------------------ */
/* 2k) Observability esemény-formázás titok-redaktálással        */
/* ------------------------------------------------------------ */

const SECRET_KEY_RE = /(api[_-]?key|password|jelszo|secret|token|authorization|credential|private[_-]?key)/i;

/** Rekurzív redaktálás: titok-mezők és titok-minták kiszűrése. */
export function redactSecrets1693b(value: unknown, depth = 0): unknown {
  if (depth > 8) return "[MELYSEG-KORLAT]";
  if (typeof value === "string") {
    return guardrailCheck(value).maskedText;
  }
  if (Array.isArray(value)) {
    return value.map((v) => redactSecrets1693b(v, depth + 1));
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SECRET_KEY_RE.test(k)
        ? "[REDAKTALVA]" : redactSecrets1693b(v, depth + 1);
    }
    return out;
  }
  return value;
}

export interface ObservabilityEventInput {
  type: "llm.call" | "llm.error" | "router.decision" | "budget.alert"
    | "guardrail.block" | "cache.hit" | "cache.miss";
  provider?: string;
  model?: string;
  keyScope?: string;
  teamScope?: string;
  inputTokens?: number;
  outputTokens?: number;
  costUsd?: number;
  latencyMs?: number;
  status?: number;
  errorKind?: ErrorKind1693b;
  metadata?: Record<string, unknown>;
  now?: number;
}

/** Egységes (standard) log-esemény: fix mezők, redaktált metadata. */
export function formatObservabilityEvent(
  input: ObservabilityEventInput,
): Record<string, unknown> {
  const now = input.now ?? Date.now();
  return {
    ts: new Date(now).toISOString(),
    event: input.type,
    provider: input.provider ?? null,
    model: input.model ?? null,
    key_scope: input.keyScope ?? null,
    team_scope: input.teamScope ?? null,
    input_tokens: input.inputTokens ?? null,
    output_tokens: input.outputTokens ?? null,
    total_tokens: (input.inputTokens ?? 0) + (input.outputTokens ?? 0),
    cost_usd: input.costUsd !== undefined ? round6(input.costUsd) : null,
    latency_ms: input.latencyMs ?? null,
    status: input.status ?? null,
    error_kind: input.errorKind ?? null,
    metadata: redactSecrets1693b(input.metadata ?? {}),
  };
}

/** Mock válasz teszteléshez — őszintén jelölve mockként. */
export function mockCompletion1693b(prompt: string, model = "mock-model"): {
  id: string; model: string; mock: true;
  choices: Array<{ message: { role: "assistant"; content: string } }>;
  usage: { promptTokens: number; completionTokens: number };
} {
  const content = `[MOCK] Válasz erre: ${String(prompt).slice(0, 80)}`;
  return {
    id: "mock-" + sha256Hex(String(prompt)).slice(0, 12),
    model, mock: true,
    choices: [{ message: { role: "assistant", content } }],
    usage: {
      promptTokens: countTokensApprox(prompt),
      completionTokens: countTokensApprox(content),
    },
  };
}

/** Gateway-konfig validálás (model_list / router / budget alapok). */
export function validateGatewayConfig(config: {
  modelList?: Array<{ modelName?: string; provider?: string; model?: string }>;
  aliases?: Record<string, string>;
  budgets?: BudgetLimit[];
  rateLimits?: Record<string, RateLimitConfig>;
}): { ok: boolean; issuesHu: string[] } {
  const issues: string[] = [];
  const names = new Set<string>();
  for (const [i, m] of (config.modelList ?? []).entries()) {
    if (!m.modelName) issues.push(`model_list[${i}]: hiányzik a modelName.`);
    else if (names.has(m.modelName)) {
      // azonos név több deploymenttel megengedett (LB), csak jelzés
    } else names.add(m.modelName);
    if (!m.provider) issues.push(`model_list[${i}]: hiányzik a provider.`);
    else if (!litellmProviderByName(m.provider) &&
        m.provider !== "custom") {
      issues.push(`model_list[${i}]: ismeretlen provider: ${m.provider} ` +
        "(nincs a 205-ös regiszterben).");
    }
    if (!m.model) issues.push(`model_list[${i}]: hiányzik a model.`);
  }
  for (const [alias, target] of Object.entries(config.aliases ?? {})) {
    const r = resolveModelAlias(alias, config.aliases ?? {});
    if (r.cycle) issues.push(`Alias-ciklus: ${alias} → ${target}.`);
  }
  for (const b of config.budgets ?? []) {
    if (!(b.maxUsd >= 0)) issues.push(`Budget ${b.scope}: maxUsd nem lehet negatív.`);
    if (!(b.windowMs > 0)) issues.push(`Budget ${b.scope}: windowMs > 0 kell.`);
  }
  for (const [scope, rl] of Object.entries(config.rateLimits ?? {})) {
    if (!(rl.rpm > 0) || !(rl.tpm > 0)) {
      issues.push(`Rate-limit ${scope}: rpm és tpm > 0 kell.`);
    }
  }
  return { ok: issues.length === 0, issuesHu: issues };
}

/* ------------------------------------------------------------ */
/* 3) Összefoglaló                                               */
/* ------------------------------------------------------------ */

export interface LitellmSummary1693b {
  total: number;
  byStatus: Record<LitellmFeatureStatus, number>;
  byKind: Record<LitellmFeatureKind, number>;
  byGroup: Record<string, number>;
  providers: number;
  openAiCompatibleProviders: number;
  searchProviders: number;
  sandboxProviders: number;
  providerDirs: number;
  envNames: number;
  prismaModels: number;
  proxyRoutes: number;
}

export function litellmSummary1693b(): LitellmSummary1693b {
  const byStatus: Record<LitellmFeatureStatus, number> = {
    "implemented": 0, "implemented-core": 0,
    "prepared-gated": 0, "needs-data": 0,
  };
  const byKind: Record<LitellmFeatureKind, number> = { mcp: 0, skill: 0 };
  const byGroup: Record<string, number> = {};
  for (const f of LITELLM_FEATURES) {
    byStatus[f.status]++;
    byKind[f.kind]++;
    byGroup[f.group] = (byGroup[f.group] ?? 0) + 1;
  }
  return {
    total: LITELLM_FEATURES.length,
    byStatus, byKind, byGroup,
    providers: LITELLM_PROVIDERS.length,
    openAiCompatibleProviders:
      LITELLM_PROVIDERS.filter((p) => p.openAiCompatible).length,
    searchProviders: LITELLM_SEARCH_PROVIDERS.length,
    sandboxProviders: LITELLM_SANDBOX_PROVIDERS.length,
    providerDirs: LITELLM_PROVIDER_DIRS.length,
    envNames: LITELLM_ENV_NAMES.length,
    prismaModels: LITELLM_PRISMA_MODELS.length,
    proxyRoutes: LITELLM_PROXY_ROUTES.length,
  };
}

/** Alias a feladatban kért summary névre. */
export const summary1693b = litellmSummary1693b;

const STATUS_HU: Record<LitellmFeatureStatus, string> = {
  "implemented": "✅ megvalósítva",
  "implemented-core": "🟢 mag kész (élő bekötés kapu mögött)",
  "prepared-gated": "🟡 előkészítve, kapu mögött",
  "needs-data": "⬜ külső adat kell",
};

/* ------------------------------------------------------------ */
/* 4) Magyar parancsok                                           */
/* ------------------------------------------------------------ */

export interface Round1693bContext {
  now?: number;
  aliases?: Record<string, string>;
}

const DEMO_CANDIDATES: ProviderCandidate[] = [
  { id: "bedrock-1", provider: "bedrock", model: "claude-sonnet",
    latencyMs: 900, costUsd: 0.012, errorRate: 0.01, rateLimitUsage: 0.3,
    inFlight: 2, healthy: true },
  { id: "openai-1", provider: "openai", model: "gpt-5",
    latencyMs: 650, costUsd: 0.02, errorRate: 0.005, rateLimitUsage: 0.6,
    inFlight: 5, healthy: true },
  { id: "ollama-1", provider: "ollama", model: "llama3.1",
    latencyMs: 1400, costUsd: 0, errorRate: 0.02, rateLimitUsage: 0.1,
    inFlight: 0, healthy: true },
  { id: "groq-1", provider: "groq", model: "llama-3.3",
    latencyMs: 300, costUsd: 0.004, errorRate: 0.03, rateLimitUsage: 0.95,
    inFlight: 9, healthy: true },
];

/**
 * Magyar parancskezelő. Ismeretlen parancsra null (a hívó továbbadhatja
 * más csomagoknak). Parancsok:
 * "litellm funkciók [csoport|státusz]", "litellm összefoglaló",
 * "litellm provider <név>", "providerek [keresés]", "provider router",
 * "budget őr", "rate limit", "guardrail teszt: <szöveg>", "cache kulcs",
 * "retry terv", "költségbecslés <input> <output>", "modell alias <név>",
 * "health check", "observability", "litellm segítség".
 */
export function handleRound1693b(
  text: string,
  ctx: Round1693bContext = {},
): string | null {
  const raw = String(text ?? "").trim();
  if (!raw) return null;
  const norm = normalizeHu1693b(raw);
  const now = ctx.now ?? Date.now();
  const s = litellmSummary1693b();

  if (/^(litellm|1693b)( segitseg| parancsok)?$/.test(norm) ||
      norm === "litellm segitseg") {
    return [
      "LiteLLM csomag (1693b) parancsok:",
      "- litellm funkciók [csoport vagy státusz] — 341 tétel regisztere",
      "- litellm összefoglaló — státuszmegoszlás és függelék-számok",
      "- providerek [keresés] — 205 provider regisztere",
      "- litellm provider <név> — egy provider részletei",
      "- provider router — pontozás + failover sorrend (mintaadattal)",
      "- budget őr / rate limit / cache kulcs / retry terv / health check",
      "- guardrail teszt: <szöveg> — PII/titok/injection ellenőrzés",
      "- költségbecslés <input token> <output token>",
      "- modell alias <név> — alias feloldás",
      "- observability — esemény-formázás redaktálással (minta)",
    ].join("\n");
  }

  if (/^(litellm osszefoglalo|litellm allapot|1693b osszefoglalo)$/.test(norm)) {
    return [
      `LiteLLM integráció (1693b): ${s.total} funkció, ` +
      `${Object.keys(s.byGroup).length} csoport.`,
      `- ✅ megvalósítva: ${s.byStatus["implemented"]}`,
      `- 🟢 mag kész: ${s.byStatus["implemented-core"]}`,
      `- 🟡 előkészítve, kapu mögött: ${s.byStatus["prepared-gated"]}`,
      `- ⬜ külső adat kell: ${s.byStatus["needs-data"]}`,
      `- kind: mcp ${s.byKind.mcp}, skill ${s.byKind.skill}`,
      `- Providerek: ${s.providers} (OpenAI-kompatibilis jelöléssel: ` +
        `${s.openAiCompatibleProviders}), search: ${s.searchProviders}, ` +
        `sandbox: ${s.sandboxProviders}, provider-könyvtár: ${s.providerDirs}`,
      `- Függelékek: ${s.proxyRoutes} proxy route, ${s.envNames} env-név, ` +
        `${s.prismaModels} Prisma modell.`,
    ].join("\n");
  }

  const featMatch = /^(?:litellm funkciok|litellm funkciolista|1693b funkciok)(?:\s+(.+))?$/
    .exec(norm);
  if (featMatch) {
    const arg = (featMatch[1] ?? "").trim();
    let list = LITELLM_FEATURES;
    let title = "LiteLLM funkciók (mind a 341)";
    const statusMap: Record<string, LitellmFeatureStatus> = {
      "megvalositva": "implemented", "implemented": "implemented",
      "mag kesz": "implemented-core", "implemented core": "implemented-core",
      "elokeszitve": "prepared-gated", "kapu": "prepared-gated",
      "prepared gated": "prepared-gated",
      "adat kell": "needs-data", "needs data": "needs-data",
    };
    if (arg && statusMap[arg]) {
      list = litellmFeaturesByStatus(statusMap[arg]!);
      title = `LiteLLM funkciók — ${STATUS_HU[statusMap[arg]!]} (${list.length})`;
    } else if (arg) {
      list = litellmFeaturesByGroup(arg);
      title = `LiteLLM funkciók — csoport: ${arg} (${list.length})`;
      if (list.length === 0) {
        return `Nincs ilyen csoport vagy státusz: "${arg}". ` +
          `Csoportok: ${Object.keys(s.byGroup).join("; ")}.`;
      }
    }
    const shown = list.slice(0, 60);
    return [
      title + (list.length > shown.length
        ? ` — első ${shown.length} mutatva, szűkíts csoporttal/státusszal.` : ""),
      ...shown.map((f) =>
        `- ${f.id}. ${f.nameHu} [${f.kind}] ${STATUS_HU[f.status]} — ${f.descriptionHu}`),
    ].join("\n");
  }

  const provMatch = /^litellm provider\s+([a-z0-9_-]+)$/.exec(norm);
  if (provMatch) {
    const p = litellmProviderByName(provMatch[1]!.replace(/ /g, "_"));
    if (!p) return `Nincs ilyen provider a 205-ös regiszterben: ${provMatch[1]}.`;
    return `Provider: ${p.name} — kategória: ${p.category}, ` +
      `OpenAI-kompatibilis jelölés: ${p.openAiCompatible ? "igen" : "nincs jelölve"}. ` +
      `Élő hívásához kulcs és jóváhagyás kell (kapu mögött).`;
  }

  const provsMatch = /^(?:providerek|litellm providerek)(?:\s+(.+))?$/.exec(norm);
  if (provsMatch) {
    const q = (provsMatch[1] ?? "").trim();
    const list = litellmProvidersSearch(q);
    if (list.length === 0) return `Nincs provider erre a keresésre: "${q}".`;
    const shown = list.slice(0, 80);
    return [
      `Providerek (${list.length}${q ? `, keresés: ${q}` : ""} / 205):`,
      shown.map((p) => p.name + (p.openAiCompatible ? " (OpenAI-komp.)" : ""))
        .join(", ") + (list.length > shown.length ? ", …" : ""),
    ].join("\n");
  }

  if (/^(provider router|litellm router|router terv|failover sorrend)$/.test(norm)) {
    const plan = planProviderRoute(DEMO_CANDIDATES, { now });
    return [
      "Provider-router (MINTAADAT — élő mérés bekötése kapu mögött):",
      plan.explanationHu,
      ...plan.order.map((o, i) =>
        `${i + 1}. ${o.candidate.id} (${o.candidate.provider}/${o.candidate.model})` +
        ` — ${o.excluded ? "kizárva" : `pontszám ${o.score.toFixed(3)}`}` +
        `: ${o.reasonsHu.join("; ")}`),
      "Stratégiák: round-robin, least-busy, latency, cost, " +
      "weighted-shuffle, least-rate-limit.",
    ].join("\n");
  }

  if (/^(budget or|litellm budget|koltseg or)$/.test(norm)) {
    const guard = new BudgetGuard1693b();
    guard.register({ scope: "key:demo", maxUsd: 10, windowMs: 86400000 }, now);
    guard.register({ scope: "team:demo", maxUsd: 50, windowMs: 86400000 }, now);
    guard.record("key:demo", 8.5, now);
    guard.record("team:demo", 8.5, now);
    const d = guard.checkAll(["key:demo", "team:demo"], 2, now);
    return [
      "Budget-őr (MINTAADAT): kulcsonként és csapatonként, ablakos reset,",
      "80%-nál riasztás, túllépésnél blokkolás.",
      ...d.decisions.map((x) => `- ${x.scope}: ${x.reasonHu}` +
        (x.alert ? " ⚠️ riasztási küszöb felett" : "")),
      `Együttes döntés $2 becslésre: ${d.allowed ? "engedélyezve" : "BLOKKOLVA"}.`,
    ].join("\n");
  }

  if (/^(rate limit|litellm rate limit|rpm tpm)$/.test(norm)) {
    const rl = new RateLimiter1693b({ rpm: 60, tpm: 100000 }, now);
    const d1 = rl.tryAcquire(2000, now);
    const snap = rl.snapshot(now);
    return [
      "Rate-limit (token bucket, RPM+TPM egyszerre, atomikus döntés):",
      `- Minta: 60 RPM / 100000 TPM, egy 2000 tokenes kérés után ` +
        `marad ${d1.remainingRequests} kérés és ${d1.remainingTokens} token.`,
      `- Kihasználtság: ${(snap.usageRatio * 100).toFixed(1)}%.`,
      "Túllépésnél retryAfterMs-t ad vissza (429-tervhez).",
    ].join("\n");
  }

  const guardMatch = /^guardrail teszt:?\s+(.+)$/i.exec(raw) ??
    /^guardrail ellenorzes:?\s+(.+)$/.exec(norm);
  if (guardMatch) {
    const payload = raw.slice(raw.indexOf(":") >= 0
      ? raw.indexOf(":") + 1 : "guardrail teszt".length).trim() ||
      guardMatch[1]!;
    const r = guardrailCheck(payload);
    return [
      `Guardrail döntés: ${r.action.toUpperCase()} — ${r.reasonHu}`,
      r.findings.length
        ? "Találatok: " + r.findings.map((f) =>
            `${f.type} (${f.severity}, ${f.sampleMasked})`).join(", ")
        : "Találat: nincs.",
      `Maszkolt szöveg: ${r.maskedText}`,
    ].join("\n");
  }
  if (/^(guardrail|litellm guardrail)$/.test(norm)) {
    return "Guardrail: PII (email, +36 telefon, kártya Luhn, IBAN mod-97), " +
      "API-kulcs/Bearer titok, prompt-injection és tiltott szavak. " +
      "Használat: guardrail teszt: <szöveg>";
  }

  if (/^(cache kulcs|litellm cache|cache dontes)$/.test(norm)) {
    const req: CacheableRequest = {
      model: "demo-model", temperature: 0,
      messages: [{ role: "user", content: "Szia!" }],
    };
    const key = cacheKeyFor(req);
    const sc = shouldCache(req);
    const dec = cacheDecision({ storedAt: now - 1000, ttlMs: 300000 }, now);
    return [
      "Cache (kulcs + TTL döntés):",
      `- Minta-kulcs: ${key}`,
      `- Cache-elhető: ${sc.cache ? "igen" : "nem"} — ${sc.reasonHu}`,
      `- TTL-döntés mintára: ${dec.state} — ${dec.reasonHu}`,
      "temperature > 0, streaming vagy érzékeny tartalom nem cache-elődik.",
    ].join("\n");
  }

  if (/^(retry terv|litellm retry|backoff terv)$/.test(norm)) {
    const p1 = retryPlan({ attempt: 1, error: { status: 429, retryAfterMs: 2000 } });
    const p2 = retryPlan({ attempt: 1, error: { status: 401 } });
    return [
      "Retry/backoff terv:",
      `- 429 után: ${p1.reasonHu}`,
      `- 401 után: ${p2.reasonHu}`,
      "Exponenciális backoff jitterrel, retry-after tiszteletben tartva, " +
      "max próbálkozás után failover.",
    ].join("\n");
  }

  const costMatch = /^koltseg(?:becsles)?\s+(\d+)\s+(\d+)$/.exec(norm);
  if (costMatch) {
    const est = estimateCostUsd({
      inputTokens: Number(costMatch[1]),
      outputTokens: Number(costMatch[2]),
      pricing: { inputPer1M: 3, outputPer1M: 15, cachedInputPer1M: 0.3 },
    });
    return `${est.noteHu} (Mintaárazás: input $3/1M, output $15/1M — ` +
      "élő árkatalógus külső adat, kapu mögött.)";
  }
  if (/^(koltsegbecsles|litellm koltseg)$/.test(norm)) {
    return "Használat: költségbecslés <input token> <output token> " +
      "(pl. költségbecslés 10000 2000).";
  }

  const aliasMatch = /^(?:modell alias|alias feloldas)\s+(.+)$/.exec(norm);
  if (aliasMatch) {
    const aliases = ctx.aliases ?? {
      "gyors": "olcsó", "olcsó": "ollama/llama3.1",
      "okos": "bedrock/claude-sonnet",
    };
    const r = resolveModelAlias(aliasMatch[1]!.trim(), aliases);
    return `Modellalias: ${r.reasonHu}`;
  }

  if (/^(health check|litellm health|egeszseg ellenorzes)$/.test(norm)) {
    const h = new HealthTracker1693b("demo-provider");
    h.recordSuccess(420, now);
    const snap = h.snapshot(now);
    return [
      "Health-check állapotgép: unknown → healthy/degraded → unhealthy " +
      "→ cooldown (circuit breaker) → half-open.",
      `- Minta: ${snap.id} állapota ${snap.state}, EWMA latency ` +
        `${snap.ewmaLatencyMs} ms, ellenőrzések: ${snap.totalChecks}.`,
      "3 egymás utáni hiba után cooldown, exponenciális hosszabbítással.",
    ].join("\n");
  }

  if (/^(observability|litellm observability|esemeny formatum)$/.test(norm)) {
    const ev = formatObservabilityEvent({
      type: "llm.call", provider: "bedrock", model: "claude-sonnet",
      inputTokens: 1200, outputTokens: 300, costUsd: 0.0081,
      latencyMs: 840, now,
      metadata: { api_key: "sk-minta-titok-1234567890", tag: "demo" },
    });
    return [
      "Observability esemény (egységes formátum, titok redaktálva):",
      JSON.stringify(ev, null, 2),
    ].join("\n");
  }

  return null;
}
