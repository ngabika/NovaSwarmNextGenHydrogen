// Modell-pool, failover, kvóta, terminál-mag (0.9.4 phase4b);
// az Ollama állapot/probe/ajánlás a phase4b-n át is elérhető.
export * from "./phase4b.js";
export type { OllamaState, OllamaStatus, OllamaProbeResult,
  HardwareInfo, OllamaRecommendation } from "./ollama.js";
