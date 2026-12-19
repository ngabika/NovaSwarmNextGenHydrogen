/**
 * NovaSwarm 0.7.0 core extension registry.
 *
 * The core contains only startup/config/state, security, model access,
 * conversation, memory, and the skill/MCP extension mechanism. Former
 * built-in features live behind this registry and do not execute until
 * their extension is explicitly enabled. Their implementation modules may
 * remain in the repository as the extension payload, but every user-facing
 * execution path must check this gate first and answer honestly when the
 * extension is absent.
 */
export type CoreExtensionId =
  'router' | 'home-assistant' | 'dreaming' | 'tippmix' | 'email' | 'calendar';

export interface CoreExtensionDefinition {
  id: CoreExtensionId;
  name: string;
  kind: 'skill' | 'mcp';
  version: string;
  description: string;
}

export const CORE_EXTENSIONS: readonly CoreExtensionDefinition[] = [
  {
    id: 'router',
    name: 'Router',
    kind: 'skill',
    version: '1.0.0',
    description: 'LAN router állapot és guarded módosítás.',
  },
  {
    id: 'home-assistant',
    name: 'Home Assistant',
    kind: 'skill',
    version: '1.0.0',
    description: 'Home Assistant entitások és guarded service hívások.',
  },
  {
    id: 'dreaming',
    name: 'Álmodozás',
    kind: 'skill',
    version: '1.0.0',
    description: 'Éjszakai memória-konszolidáció és reggeli csomag.',
  },
  {
    id: 'tippmix',
    name: 'Tippmix',
    kind: 'skill',
    version: '1.0.0',
    description: 'Valós meccslista és csak kérésre szelvény.',
  },
  {
    id: 'email',
    name: 'Email',
    kind: 'mcp',
    version: '1.0.0',
    description: 'Gmail keresés feladó és tárgy szinten.',
  },
  {
    id: 'calendar',
    name: 'Naptár',
    kind: 'mcp',
    version: '1.0.0',
    description: 'Google Naptár lekérdezés valós eseményekkel.',
  },
] as const;

const EXTENSION_IDS = new Set<string>(CORE_EXTENSIONS.map((e) => e.id));

export function normalizeEnabledExtensions(value: unknown): CoreExtensionId[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((v): v is CoreExtensionId => EXTENSION_IDS.has(String(v))))];
}

export function isExtensionEnabled(
  settings: { enabledExtensions?: unknown } | null | undefined,
  id: CoreExtensionId
): boolean {
  return normalizeEnabledExtensions(settings?.enabledExtensions).includes(id);
}

export function extensionDefinition(id: CoreExtensionId): CoreExtensionDefinition {
  return CORE_EXTENSIONS.find((e) => e.id === id)!;
}

export function extensionNotInstalledAnswer(id: CoreExtensionId): string {
  const def = extensionDefinition(id);
  return `A(z) ${def.name} bővítmény nincs telepítve az alaprendszerben, ezért nem futtatom és adatot nem találok ki. Telepítés és bekapcsolás után skill/MCP bővítményként használható (verzió ${def.version}).`;
}

export function listCoreExtensions(settings: { enabledExtensions?: unknown }) {
  const enabled = new Set(normalizeEnabledExtensions(settings.enabledExtensions));
  return CORE_EXTENSIONS.map((def) => ({ ...def, enabled: enabled.has(def.id) }));
}
