// Egységes állapot (spec 3.1): egyetlen cfg objektum az igazság-forrás.
// A config.json + data/ vault formátum kompatibilis a 0.9.4-gyel:
// titkok csak a vault mezőben, AES-256-GCM-mel titkosítva (server/index.ts).
export const VERSION = "0.9.5" as const;

export interface NovaConfig {
  rootAccess: boolean; // host kapu, alap KI (spec 8.2)
  lockdown: boolean;
  language: string;
  ollamaOnly: boolean;
  ollamaUrl: string; // üres = nincs bekötve (nem hamisítunk alapértéket)
  ollamaModel: string;
  providerOrder?: string[];
  providerKeys?: Record<string, string[]>;
  providerKeyIndex?: Record<string, number>;
  [key: string]: unknown;
}

export type AuditFn = (event: string, detail?: string) => unknown;

/** A host kapu egyetlen ellenőrzési pontja: cfg.rootAccess (spec 8.2). */
export function isHostGateOpen(cfg: Pick<NovaConfig, "rootAccess">): boolean {
  return cfg.rootAccess === true;
}
