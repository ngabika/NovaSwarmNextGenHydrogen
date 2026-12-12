import { safeFetch } from '../security/safeFetch';

const __sf = (u: string | URL, init?: RequestInit) =>
  safeFetch(u, { ...(init as any), profile: 'public', caller: 'pluginManager' });

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  FeatureFlagConfig,
  FeatureFlagStage,
  ModuleCatalogItem,
  ModuleResourceBudget,
  PlatformPluginRecord,
  PluginExecutionResult,
  PluginPermissionScope,
} from '../../shared/types';
import { isCatalogSourceWhitelisted } from '../mcp/manager';
import { runStrictJsSandbox, type StrongSandboxBackend } from '../sandbox/supervisorSandbox';
import { validateSafeOutboundUrl } from '../security/egressAndCrypto';
import { appendAuditLog, createApprovalRequest, getState, updateState } from '../state/store';
import { publishPlatformEvent } from './eventBus';
import { measureOperationSync } from './profilerAndQuotas';

export const MODULE_RESOURCE_BUDGETS: ModuleResourceBudget[] = [
  {
    moduleId: 'mod-today',
    nameHu: 'Ma (Kezdőlap)',
    ramMb: 12,
    cpuPct: 2,
    diskMb: 1,
    estimatedCostUsd: 0,
    heavy: false,
    enabledByDefaultOnLowRam: true,
    lazyChunk: 'OverviewDashboard',
  },
  {
    moduleId: 'mod-chat',
    nameHu: 'Beszélgetés & Kanban',
    ramMb: 28,
    cpuPct: 8,
    diskMb: 4,
    estimatedCostUsd: 0.02,
    heavy: false,
    enabledByDefaultOnLowRam: true,
    lazyChunk: 'SwarmChatView',
  },
  {
    moduleId: 'mod-agents-roster',
    nameHu: 'Ágensek & Szervezet',
    ramMb: 36,
    cpuPct: 12,
    diskMb: 6,
    estimatedCostUsd: 0.04,
    heavy: false,
    enabledByDefaultOnLowRam: true,
    lazyChunk: 'OrgAgentsView',
  },
  {
    moduleId: 'mod-memory',
    nameHu: 'Memória, RAG & Wiki',
    ramMb: 180,
    cpuPct: 28,
    diskMb: 65,
    estimatedCostUsd: 0.01,
    heavy: true,
    enabledByDefaultOnLowRam: false,
    lazyChunk: 'MemoryDreamingView',
  },
  {
    moduleId: 'mod-workbench',
    nameHu: 'Munkapad & Fejlesztőstúdió',
    ramMb: 64,
    cpuPct: 22,
    diskMb: 20,
    estimatedCostUsd: 0.03,
    heavy: false,
    enabledByDefaultOnLowRam: true,
    lazyChunk: 'WorkbenchView',
  },
  {
    moduleId: 'mod-terminal',
    nameHu: 'Terminál',
    ramMb: 22,
    cpuPct: 6,
    diskMb: 2,
    estimatedCostUsd: 0,
    heavy: false,
    enabledByDefaultOnLowRam: true,
    lazyChunk: 'TerminalView',
  },
  {
    moduleId: 'mod-personal-life',
    nameHu: 'Személyes élet, Pénzügy & Okosotthon',
    ramMb: 44,
    cpuPct: 10,
    diskMb: 12,
    estimatedCostUsd: 0.01,
    heavy: false,
    enabledByDefaultOnLowRam: true,
    lazyChunk: 'EcosystemView',
  },
  {
    moduleId: 'mod-automations',
    nameHu: 'Automatizmusok & Csatornák',
    ramMb: 48,
    cpuPct: 14,
    diskMb: 10,
    estimatedCostUsd: 0.02,
    heavy: false,
    enabledByDefaultOnLowRam: true,
    lazyChunk: 'EcosystemView',
  },
  {
    moduleId: 'mod-models',
    nameHu: 'Modellek, Kulcsok & Ollama',
    ramMb: 520,
    cpuPct: 55,
    diskMb: 1800,
    estimatedCostUsd: 0.05,
    heavy: true,
    enabledByDefaultOnLowRam: false,
    lazyChunk: 'ModelsRouterView',
  },
  {
    moduleId: 'mod-mcp',
    nameHu: 'MCP Bővítmények, Skillek & Botok',
    ramMb: 145,
    cpuPct: 24,
    diskMb: 45,
    estimatedCostUsd: 0.02,
    heavy: true,
    enabledByDefaultOnLowRam: false,
    lazyChunk: 'McpSkillsView',
  },
  {
    moduleId: 'mod-autonomy',
    nameHu: 'Autonómia & Garanciák',
    ramMb: 30,
    cpuPct: 8,
    diskMb: 4,
    estimatedCostUsd: 0,
    heavy: false,
    enabledByDefaultOnLowRam: true,
    lazyChunk: 'AutonomyCenterView',
  },
  {
    moduleId: 'mod-system-ops',
    nameHu: 'Üzemeltetés, Szerver & Eszközlabor',
    ramMb: 160,
    cpuPct: 30,
    diskMb: 40,
    estimatedCostUsd: 0,
    heavy: true,
    enabledByDefaultOnLowRam: false,
    lazyChunk: 'SystemOpsView',
  },
  {
    moduleId: 'mod-settings',
    nameHu: 'Beállítások & Funkciók',
    ramMb: 14,
    cpuPct: 2,
    diskMb: 2,
    estimatedCostUsd: 0,
    heavy: false,
    enabledByDefaultOnLowRam: true,
    lazyChunk: 'SettingsView',
  },
];

const DEFAULT_FEATURE_FLAGS: Record<string, FeatureFlagConfig> = {
  'platform.pluginStore': {
    id: 'platform.pluginStore',
    stage: 'on',
    rolloutPct: 100,
    description: 'F281–F282 Modul-áruház & Sandbox plugin API',
  },
  'platform.jobQueue': {
    id: 'platform.jobQueue',
    stage: 'on',
    rolloutPct: 100,
    description: 'F284 Prioritásos háttérfeladat-sor',
  },
  'platform.multiLayerCache': {
    id: 'platform.multiLayerCache',
    stage: 'on',
    rolloutPct: 100,
    description: 'F287 Többrétegű gyorsítótár',
  },
  'platform.profiler': {
    id: 'platform.profiler',
    stage: 'on',
    rolloutPct: 100,
    description: 'F286 Teljesítmény-profilozó',
  },
  'platform.scopedTokens': {
    id: 'platform.scopedTokens',
    stage: 'beta',
    rolloutPct: 100,
    description: 'F290 Korlátozott külső API tokenek',
  },
  'reliability.localCrashReporter': {
    id: 'reliability.localCrashReporter',
    stage: 'off',
    rolloutPct: 0,
    description: 'F214 Opcionális anonimizált helyi hibajelentő',
  },
  'reliability.piLowRamGuard': {
    id: 'reliability.piLowRamGuard',
    stage: 'on',
    rolloutPct: 100,
    description: 'F217 2 GB RAM Raspberry Pi modul-korlátozó',
  },
  'ui.accessibilityMode': {
    id: 'ui.accessibilityMode',
    stage: 'on',
    rolloutPct: 100,
    description: 'F207 Akadálymentesítési nagy betű / magas kontraszt',
  },
  'security.attackSimulation': {
    id: 'security.attackSimulation',
    stage: 'on',
    rolloutPct: 100,
    description: 'F083 Rendszeres támadásszimulációs tesztkészlet',
  },
  'security.outboundAllowlist': {
    id: 'security.outboundAllowlist',
    stage: 'off',
    rolloutPct: 0,
    description: 'F087 Opcionális kimenő forgalom engedélyezőlista',
  },
  'pi.nutUpsMonitor': {
    id: 'pi.nutUpsMonitor',
    stage: 'beta',
    rolloutPct: 100,
    description: 'F077 NUT UPS szünetmentes áramellátás integráció',
  },
  'pi.healthHistory30d': {
    id: 'pi.healthHistory30d',
    stage: 'on',
    rolloutPct: 100,
    description: 'F079 30 napos rendszer-egészségi napló',
  },
  'memory.knowledgeHub': {
    id: 'memory.knowledgeHub',
    stage: 'on',
    rolloutPct: 100,
    description: 'F011–F020 Tudásközpont (DOCX/PDF, Tények, Q&A, Gráf)',
  },
  'smarthome.studio': {
    id: 'smarthome.studio',
    stage: 'on',
    rolloutPct: 100,
    description: 'F041–F050 Okosotthon Stúdió (jelenetek, energia, klíma, öntözés, anomália)',
  },
  'smarthome.localCameraEvents': {
    id: 'smarthome.localCameraEvents',
    stage: 'beta',
    rolloutPct: 100,
    description: 'F050 Kamera eseményösszefoglaló (helyi alapértelmezés, felhő tiltva)',
  },
  'network.diagnosticsSuite': {
    id: 'network.diagnosticsSuite',
    stage: 'on',
    rolloutPct: 100,
    description: 'F031–F040 LAN élettörténet, router adapterek, SNMP és port audit',
  },
  'comms.notificationHub': {
    id: 'comms.notificationHub',
    stage: 'on',
    rolloutPct: 100,
    description: 'F091–F100 Kommunikációs központ, csendes órák, digest és Matrix',
  },
  'devtools.studio': {
    id: 'devtools.studio',
    stage: 'on',
    rolloutPct: 100,
    description:
      'F061–F070 Fejlesztői Stúdió (Git, Sandbox Review, Docker, Napló, Drift, Titok, CI, Docs)',
  },
  'productivity.agendaHub': {
    id: 'productivity.agendaHub',
    stage: 'on',
    rolloutPct: 100,
    description:
      'F101–F110 Napirend és Produktivitás (Reggeli csomag, GTD, Fókuszvédelem, Pomodoro, Heti terv)',
  },
  'finance.personalStudio': {
    id: 'finance.personalStudio',
    stage: 'on',
    rolloutPct: 100,
    description:
      'F111–F120 Személyes Pénzügy Stúdió (helyi CSV, rezsi, keret, MNB, számla-OCR, áremelés)',
  },
  'wellness.healthStudio': {
    id: 'wellness.healthStudio',
    stage: 'on',
    rolloutPct: 100,
    description:
      'F121–F130 Helyi Egészség & Életmód Stúdió (nem orvosi, titkosított étrend, levegőminőség)',
  },
  'learning.contentStudio': {
    id: 'learning.contentStudio',
    stage: 'on',
    rolloutPct: 100,
    description:
      'F131–F140 Tanulás & Tartalom Stúdió (SM-2, nyelvgyakorló, összefoglaló, kvíz, dosszié)',
  },
  'media.creativeStudio': {
    id: 'media.creativeStudio',
    stage: 'on',
    rolloutPct: 100,
    description:
      'F141–F150 Média & Kreatív Stúdió (átírás, fotórendező, képméretezés, dia, képeslap)',
  },
  'media.localVisionCaption': {
    id: 'media.localVisionCaption',
    stage: os.totalmem() / (1024 * 1024) <= 2200 ? 'off' : 'beta',
    rolloutPct: os.totalmem() / (1024 * 1024) <= 2200 ? 0 : 100,
    description:
      'F142 Helyi vision képleírás és alt-szöveg (2 GB RAM Pi-n alapból kikapcsolva, becslés ~1.8 GB RAM)',
  },
  'travel.huLocalSuite': {
    id: 'travel.huLocalSuite',
    stage: 'on',
    rolloutPct: 100,
    description:
      'F151–F160 Magyarországi Utazás & Helyi Központ (időjárás, MÁV/BKK, üzemanyag, ünnepnapok, költségosztó)',
  },
  'family.homeOrgSuite': {
    id: 'family.homeOrgSuite',
    stage: 'on',
    rolloutPct: 100,
    description:
      'F161–F170 Család & Otthoni Szervezés (helyi-első adatvédelem, szerepkörök, QR leltár, garancia)',
  },
  'business.novaRentSuite': {
    id: 'business.novaRentSuite',
    stage: 'on',
    rolloutPct: 100,
    description:
      'F171–F180 Vállalkozás & NovaRent (CRM, számla/PDF, bérlés, készlet, robots-tiszteletben tartó árfigyelő)',
  },
  'data.analyticsSuite': {
    id: 'data.analyticsSuite',
    stage: 'on',
    rolloutPct: 100,
    description:
      'F181–F190 Adat és elemzés (CSV/XML, SVG grafikon, read-only SQLite, tisztító, riport, anomália, KPI, export, előrejelzés, Vault csatlakozók)',
  },
  'office.documentsSuite': {
    id: 'office.documentsSuite',
    stage: 'on',
    rolloutPct: 100,
    description:
      'F191–F200 Dokumentumok és irodai (PDF összefűzés/vágás/aláírás, sablonok, diff, HU PII maszkolás, QR/vonalkód, mapparendező)',
  },
  'integrations.externalHub': {
    id: 'integrations.externalHub',
    stage: 'on',
    rolloutPct: 100,
    description:
      'F221–F230 Integrációk Hub (Home Assistant, MQTT, Zigbee2MQTT, CalDAV, WebDAV, Immich, Paperless, Plex/Jellyfin, Pi-hole, Prometheus)',
  },
  'agents.rolesCollabSuite': {
    id: 'agents.rolesCollabSuite',
    stage: 'on',
    rolloutPct: 100,
    description:
      'F231–F240 Ágens-szerepkörök és együttműködés (szerep/csapat sablonok, vitafórum, hangnem, teljesítménykártya, felelősségi mátrix, handoff, sandbox, import/export)',
  },
  'privacy.complianceSuite': {
    id: 'privacy.complianceSuite',
    stage: 'on',
    rolloutPct: 100,
    description:
      'F241–F250 Adatvédelem és megfelelés (adatleltár, Elfelejtés varázsló, bejövő PII szűrő, megőrzési szabályok, hozzáférési napló, titkosított mappák és export)',
  },
  'autonomy.advancedLearningSuite': {
    id: 'autonomy.advancedLearningSuite',
    stage: 'on',
    rolloutPct: 100,
    description:
      'F251–F260 Haladó autonómia és tanulás (szokás→szabály, öngyógyító szabályok, A/B kísérletek, terv-előnézet, kockázati mód, Mit tanultál?, checkpointok, költség-autopilóta)',
  },
  'voice.localSpeechSuite': {
    id: 'voice.localSpeechSuite',
    stage: 'on',
    rolloutPct: 100,
    description:
      'F261–F270 Helyi hang és beszéd (ébresztőszó, offline STT, magyar TTS, okosotthon hangparancs, napi összefoglaló, éjszakai csendes mód, Telegram hangválasz)',
  },
  'fileshare.workspaceHub': {
    id: 'fileshare.workspaceHub',
    stage: 'on',
    rolloutPct: 100,
    description:
      'F271–F280 Fájl- és adatmegosztás (LAN QR, vágólap-szinkron, Syncthing, letöltő, kereső, SHA-256 duplikátum, mappamegfigyelő, lejáró link, képkezelő, jelentés)',
  },
  'qa.testingQualitySuite': {
    id: 'qa.testingQualitySuite',
    stage: 'on',
    rolloutPct: 100,
    description:
      'F291–F300 Tesztelés és minőség (300/300 funkció-önteszt jegyzék, kaosz-teszt, Pi terhelés, UI regresszió, CI biztonság, mock pack, frissítés-szimuláció, telepítő mátrix, docs, hatáselemző)',
  },
};

// Track lazily initialized runtime modules (F218)
const loadedRuntimeModules = new Set<string>(['vault-store', 'security-guard', 'central-router']);

export function markModuleLoaded(moduleId: string): void {
  if (moduleId.trim()) {
    loadedRuntimeModules.add(moduleId.trim());
    publishPlatformEvent('module:loaded', 'lazyLoader', { moduleId: moduleId.trim() });
  }
}

export function getLazyModuleStatus(): {
  loaded: string[];
  deferred: string[];
} {
  const all = MODULE_RESOURCE_BUDGETS.map((m) => m.moduleId);
  const loaded = Array.from(loadedRuntimeModules);
  const deferred = all.filter((id) => !loadedRuntimeModules.has(id));
  return { loaded, deferred };
}

export function getHostResourceBudgetOverview(): {
  ramTotalMb: number;
  lowRamPiMode: boolean;
  heavyModuleLimit: number;
  activeHeavyPluginsCount: number;
  budgets: ModuleResourceBudget[];
} {
  const ramTotalMb = Math.round(os.totalmem() / (1024 * 1024));
  const lowRamPiMode = ramTotalMb <= 2200;
  const s = getState();
  const heavyModuleLimit = s.settings.heavyModuleLimit ?? (lowRamPiMode ? 1 : 4);
  const activeHeavyPluginsCount = (s.platformPlugins || []).filter(
    (p) => p.enabled && p.resourceEstimate?.heavy
  ).length;

  return {
    ramTotalMb,
    lowRamPiMode,
    heavyModuleLimit,
    activeHeavyPluginsCount,
    budgets: MODULE_RESOURCE_BUDGETS,
  };
}

export function listFeatureFlags(): FeatureFlagConfig[] {
  const saved = getState().settings.featureFlags || {};
  const merged: Record<string, FeatureFlagConfig> = { ...DEFAULT_FEATURE_FLAGS };
  for (const [k, v] of Object.entries(saved)) {
    merged[k] = { ...merged[k], ...v, id: k };
  }
  return Object.values(merged).sort((a, b) => a.id.localeCompare(b.id));
}

export function isFeatureFlagEnabled(flagId: string, subjectHashSeed = 'default'): boolean {
  const flags = listFeatureFlags();
  const found = flags.find((f) => f.id === flagId);
  if (!found) return false;
  if (found.stage === 'off' || found.rolloutPct <= 0) return false;
  if (found.stage === 'on' && found.rolloutPct >= 100) return true;
  const bucket =
    crypto.createHash('sha256').update(`${flagId}:${subjectHashSeed}`).digest()[0] % 100;
  return bucket < found.rolloutPct;
}

export function updateFeatureFlag(
  flagId: string,
  patch: { stage?: FeatureFlagStage; rolloutPct?: number; description?: string }
): FeatureFlagConfig {
  const cleanId = flagId.trim();
  if (!cleanId || !/^[a-zA-Z0-9._-]+$/.test(cleanId)) {
    throw new Error('Érvénytelen feature-flag azonosító.');
  }
  let updated!: FeatureFlagConfig;
  updateState((s) => {
    s.settings.featureFlags = s.settings.featureFlags ?? {};
    const prev = s.settings.featureFlags[cleanId] ||
      DEFAULT_FEATURE_FLAGS[cleanId] || {
        id: cleanId,
        stage: 'off' as FeatureFlagStage,
        rolloutPct: 0,
      };
    const nextStage: FeatureFlagStage =
      patch.stage === 'off' || patch.stage === 'beta' || patch.stage === 'on'
        ? patch.stage
        : prev.stage;
    const nextPct =
      typeof patch.rolloutPct === 'number'
        ? Math.max(0, Math.min(100, Math.round(patch.rolloutPct)))
        : nextStage === 'off'
          ? 0
          : nextStage === 'on' && prev.rolloutPct === 0
            ? 100
            : prev.rolloutPct;

    updated = {
      id: cleanId,
      stage: nextStage,
      rolloutPct: nextPct,
      description: patch.description !== undefined ? patch.description : prev.description,
      updatedAt: new Date().toISOString(),
    };
    s.settings.featureFlags[cleanId] = updated;
  });
  publishPlatformEvent('flag:updated', 'featureFlags', updated);
  return updated;
}

export function loadLocalModuleCatalog(catalogPathOverride?: string): ModuleCatalogItem[] {
  const target = catalogPathOverride || path.resolve(process.cwd(), 'config/module-catalog.json');
  if (!fs.existsSync(target)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(target, 'utf8')) as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (item): item is ModuleCatalogItem =>
        Boolean(item) &&
        typeof (item as ModuleCatalogItem).id === 'string' &&
        typeof (item as ModuleCatalogItem).name === 'string'
    );
  } catch {
    return [];
  }
}

export async function fetchTrustedRemoteModuleCatalog(
  catalogUrl: string
): Promise<ModuleCatalogItem[]> {
  const cleanUrl = catalogUrl.trim();
  if (!isCatalogSourceWhitelisted(cleanUrl)) {
    throw new Error('A megadott távoli modul-index URL nem szerepel a szigorú fehérlistában.');
  }
  const safe = await validateSafeOutboundUrl(cleanUrl);
  if (!safe.safe) {
    throw new Error(
      `SSRF védelem blokkolta a távoli katalógus URL-t: ${safe.reason || 'tiltott cím'}`
    );
  }
  const res = await __sf(cleanUrl, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`Katalógus lekérés sikertelen (HTTP ${res.status}).`);
  const data = (await res.json()) as unknown;
  if (!Array.isArray(data)) return [];
  return data
    .filter(
      (x): x is ModuleCatalogItem =>
        Boolean(x) &&
        typeof (x as ModuleCatalogItem).id === 'string' &&
        typeof (x as ModuleCatalogItem).name === 'string'
    )
    .map((item) => ({ ...item, sourceOrigin: 'trusted_url' }));
}

function classifyPluginServerSide(candidate: {
  id: string;
  kind: 'sandbox_js' | 'http_allowlist';
  requestedPermissions: PluginPermissionScope[];
  entrypointCode?: string;
  endpointUrl?: string;
  catalogVerifiedOrigin: 'local_catalog' | 'trusted_url' | 'untrusted_external';
}): {
  sourceOrigin: 'local_catalog' | 'trusted_url' | 'untrusted_external';
  riskLevel: 'low' | 'medium' | 'high';
  requiresApproval: boolean;
  reasons: string[];
} {
  const reasons: string[] = [];
  const perms = candidate.requestedPermissions || [];
  let riskLevel: 'low' | 'medium' | 'high' = 'low';

  if (candidate.catalogVerifiedOrigin === 'untrusted_external') {
    riskLevel = 'high';
    reasons.push('Külső / inline nem fehérlistázott forrás');
  }
  if (perms.includes('exec:host')) {
    riskLevel = 'high';
    reasons.push('Gazdagép-futtatási (exec:host) jogosultsági igény');
  }
  if (perms.includes('network:allowlist') || candidate.kind === 'http_allowlist') {
    if (riskLevel === 'low') riskLevel = 'medium';
    reasons.push('Hálózati kimenő jogosultság (network:allowlist)');
  }
  if (
    candidate.entrypointCode &&
    /\b(child_process|spawn|execSync|eval|Function)\b/.test(candidate.entrypointCode)
  ) {
    riskLevel = 'high';
    reasons.push('Gyanús kódrészlet a plugin belépési pontjában');
  }

  const requiresApproval =
    candidate.catalogVerifiedOrigin === 'untrusted_external' ||
    riskLevel === 'high' ||
    perms.includes('exec:host');

  return {
    sourceOrigin: candidate.catalogVerifiedOrigin,
    riskLevel,
    requiresApproval,
    reasons,
  };
}

export async function installPlatformPlugin(input: {
  catalogId?: string;
  remoteCatalogUrl?: string;
  acknowledgeResourceWarning?: boolean;
  inlineCandidate?: {
    id: string;
    name: string;
    version?: string;
    description?: string;
    kind: 'sandbox_js' | 'http_allowlist';
    requestedPermissions?: PluginPermissionScope[];
    entrypointCode?: string;
    endpointUrl?: string;
    // Intentionally ignored client claims (security rule):
    sourceOrigin?: string;
    riskLevel?: string;
  };
}): Promise<{
  ok: boolean;
  status: 'installed' | 'pending_approval';
  plugin: PlatformPluginRecord;
  warning?: string;
}> {
  let verifiedItem: ModuleCatalogItem | null = null;
  let catalogVerifiedOrigin: 'local_catalog' | 'trusted_url' | 'untrusted_external' =
    'untrusted_external';
  let sourceRef = 'inline_submission';

  if (input.catalogId && !input.remoteCatalogUrl) {
    const localItems = loadLocalModuleCatalog();
    verifiedItem = localItems.find((x) => x.id === input.catalogId) || null;
    if (!verifiedItem) {
      throw new Error(
        `A(z) "${input.catalogId}" azonosítójú modul nem található a helyi katalógusban.`
      );
    }
    catalogVerifiedOrigin = 'local_catalog';
    sourceRef = 'config/module-catalog.json';
  } else if (input.catalogId && input.remoteCatalogUrl) {
    const remoteItems = await fetchTrustedRemoteModuleCatalog(input.remoteCatalogUrl);
    verifiedItem = remoteItems.find((x) => x.id === input.catalogId) || null;
    if (!verifiedItem) {
      throw new Error(`A(z) "${input.catalogId}" nem található a fehérlistás távoli indexben.`);
    }
    catalogVerifiedOrigin = 'trusted_url';
    sourceRef = input.remoteCatalogUrl.trim();
  } else if (input.inlineCandidate) {
    // SECURITY: Always treat direct submission as untrusted_external regardless of client payload
    catalogVerifiedOrigin = 'untrusted_external';
    const c = input.inlineCandidate;
    verifiedItem = {
      id: c.id.trim() || `plugin-${crypto.randomUUID().slice(0, 8)}`,
      name: c.name.trim() || 'Névtelen modul',
      version: c.version?.trim() || '0.1.0',
      description: c.description?.trim() || 'Harmadik fél által beküldött modul.',
      kind: c.kind === 'http_allowlist' ? 'http_allowlist' : 'sandbox_js',
      riskLevel: 'high',
      requestedPermissions: Array.isArray(c.requestedPermissions)
        ? c.requestedPermissions
        : ['compute:sandbox'],
      entrypointCode: c.entrypointCode,
      endpointUrl: c.endpointUrl,
      sourceOrigin: 'trusted_url',
      resourceEstimate: { ramMb: 64, cpuPct: 15, diskMb: 5, estimatedCostUsd: 0, heavy: false },
    };
  } else {
    throw new Error('Adj meg catalogId-t vagy inlineCandidate modult.');
  }

  if (verifiedItem.kind === 'http_allowlist' && verifiedItem.endpointUrl) {
    const safeUrl = await validateSafeOutboundUrl(verifiedItem.endpointUrl);
    if (!safeUrl.safe) {
      throw new Error(`Tiltott modul URL: ${safeUrl.reason || 'SSRF védelem'}`);
    }
  }

  const assessment = classifyPluginServerSide({
    id: verifiedItem.id,
    kind: verifiedItem.kind,
    requestedPermissions: verifiedItem.requestedPermissions,
    entrypointCode: verifiedItem.entrypointCode,
    endpointUrl: verifiedItem.endpointUrl,
    catalogVerifiedOrigin,
  });

  // F217: 2 GB Pi heavy module limit check
  const budgetOverview = getHostResourceBudgetOverview();
  if (
    verifiedItem.resourceEstimate.heavy &&
    budgetOverview.lowRamPiMode &&
    budgetOverview.activeHeavyPluginsCount >= budgetOverview.heavyModuleLimit &&
    !input.acknowledgeResourceWarning
  ) {
    throw new Error(
      `2 GB Pi erőforrás-védelem: túl sok aktív nehéz modul (${budgetOverview.activeHeavyPluginsCount}/${budgetOverview.heavyModuleLimit}). Becsült igény: ${verifiedItem.resourceEstimate.ramMb} MB RAM, ${verifiedItem.resourceEstimate.cpuPct}% CPU.`
    );
  }

  const now = new Date().toISOString();
  const plugin: PlatformPluginRecord = {
    id: verifiedItem.id,
    name: verifiedItem.name,
    version: verifiedItem.version,
    description: verifiedItem.description,
    kind: verifiedItem.kind,
    sourceOrigin: assessment.sourceOrigin,
    sourceRef,
    riskLevel: assessment.riskLevel,
    requestedPermissions: verifiedItem.requestedPermissions,
    entrypointCode: verifiedItem.entrypointCode,
    endpointUrl: verifiedItem.endpointUrl,
    enabled:
      !assessment.requiresApproval &&
      !(
        verifiedItem.resourceEstimate.heavy &&
        budgetOverview.lowRamPiMode &&
        !input.acknowledgeResourceWarning
      ),
    approvalStatus: assessment.requiresApproval ? 'pending' : 'approved',
    resourceEstimate: verifiedItem.resourceEstimate,
    installedAt: now,
    lastRunAt: null,
  };

  if (assessment.requiresApproval) {
    const approval = createApprovalRequest({
      type: 'sensitive_selfmod',
      title: `Harmadik fél modul jóváhagyás: ${plugin.name} (${plugin.id})`,
      commandOrTarget: `plugin:${plugin.id}:${plugin.sourceOrigin}`,
      requestedBy: 'Modul-áruház Őr (plugin-manager)',
      impactSummary: `Okok: ${assessment.reasons.join('; ')} · Jogosultságok: ${plugin.requestedPermissions.join(', ')}`,
    });
    plugin.approvalId = approval.id;
    updateState((s) => {
      s.pluginPendingApprovals = [
        plugin,
        ...(s.pluginPendingApprovals || []).filter((p) => p.id !== plugin.id),
      ];
    });
    appendAuditLog({
      type: 'security',
      sourceAgentId: 'plugin-manager',
      sourceAgentName: 'Modul-áruház Őr',
      message: `Plugin telepítés tulajdonosi jóváhagyásra vár: ${plugin.id} (${assessment.riskLevel} kockázat).`,
      verifiedExecution: true,
    });
    publishPlatformEvent('plugin:pending_approval', 'pluginManager', {
      id: plugin.id,
      risk: plugin.riskLevel,
    });
    return {
      ok: true,
      status: 'pending_approval',
      plugin,
      warning: assessment.reasons.join('; '),
    };
  }

  updateState((s) => {
    s.platformPlugins = [plugin, ...(s.platformPlugins || []).filter((p) => p.id !== plugin.id)];
  });
  markModuleLoaded(plugin.id);
  appendAuditLog({
    type: 'system',
    sourceAgentId: 'plugin-manager',
    sourceAgentName: 'Modul-áruház',
    message: `Fehérlistás modul telepítve: ${plugin.name} (${plugin.id} v${plugin.version}).`,
    verifiedExecution: true,
  });
  publishPlatformEvent('plugin:installed', 'pluginManager', { id: plugin.id });
  return { ok: true, status: 'installed', plugin };
}

export function resolvePendingPluginApproval(
  pluginId: string,
  decision: 'approve' | 'reject'
): PlatformPluginRecord | null {
  let resolved: PlatformPluginRecord | null = null;
  updateState((s) => {
    const pendingList = s.pluginPendingApprovals || [];
    const target = pendingList.find((p) => p.id === pluginId);
    if (!target) return;
    s.pluginPendingApprovals = pendingList.filter((p) => p.id !== pluginId);
    if (target.approvalId) {
      const req = s.approvals.find((a) => a.id === target.approvalId);
      if (req) {
        req.status = decision === 'approve' ? 'approved' : 'rejected';
        req.resolvedAt = new Date().toISOString();
      }
    }
    if (decision === 'approve') {
      resolved = { ...target, approvalStatus: 'approved', enabled: true };
      s.platformPlugins = [resolved, ...(s.platformPlugins || []).filter((p) => p.id !== pluginId)];
    } else {
      resolved = { ...target, approvalStatus: 'rejected', enabled: false };
    }
  });
  if (resolved) {
    publishPlatformEvent(`plugin:${decision}d`, 'pluginManager', { id: pluginId });
  }
  return resolved;
}

export function setPlatformPluginEnabled(
  pluginId: string,
  enabled: boolean,
  acknowledgeResourceWarning = false
): PlatformPluginRecord {
  const overview = getHostResourceBudgetOverview();
  let updated: PlatformPluginRecord | null = null;
  updateState((s) => {
    const plugin = (s.platformPlugins || []).find((p) => p.id === pluginId);
    if (!plugin) return;
    if (plugin.approvalStatus !== 'approved') {
      throw new Error('Nem jóváhagyott plugin nem engedélyezhető.');
    }
    if (
      enabled &&
      plugin.resourceEstimate?.heavy &&
      overview.lowRamPiMode &&
      !acknowledgeResourceWarning
    ) {
      throw new Error(
        `Nehéz modul figyelmeztetés (${plugin.resourceEstimate.ramMb} MB RAM, ${plugin.resourceEstimate.cpuPct}% CPU): erősítsd meg az engedélyezést.`
      );
    }
    plugin.enabled = enabled;
    updated = { ...plugin };
  });
  if (!updated) throw new Error('Plugin nem található.');
  return updated;
}

export function uninstallPlatformPlugin(pluginId: string): boolean {
  let removed = false;
  updateState((s) => {
    const before = (s.platformPlugins || []).length;
    s.platformPlugins = (s.platformPlugins || []).filter((p) => p.id !== pluginId);
    s.pluginPendingApprovals = (s.pluginPendingApprovals || []).filter((p) => p.id !== pluginId);
    removed = s.platformPlugins.length < before;
  });
  if (removed) {
    publishPlatformEvent('plugin:uninstalled', 'pluginManager', { id: pluginId });
  }
  return removed;
}

export function executePluginInSandbox(
  pluginId: string,
  inputData: Record<string, unknown> = {},
  testHooks?: {
    _testBackendOverride?: StrongSandboxBackend | null;
    _testMockExecutor?: Parameters<typeof runStrictJsSandbox>[0]['_testMockExecutor'];
  }
): PluginExecutionResult {
  const s = getState();
  const plugin = (s.platformPlugins || []).find((p) => p.id === pluginId);
  if (!plugin) {
    return {
      ok: false,
      pluginId,
      backendUsed: 'none',
      durationMs: 0,
      stdout: '',
      error: 'A megadott plugin nincs telepítve vagy még jóváhagyásra vár.',
      code: 'PLUGIN_NOT_FOUND',
    };
  }
  if (!plugin.enabled || plugin.approvalStatus !== 'approved') {
    return {
      ok: false,
      pluginId,
      backendUsed: 'none',
      durationMs: 0,
      stdout: '',
      error: 'A plugin le van tiltva vagy nincs jóváhagyva.',
      code: 'PLUGIN_DISABLED',
    };
  }
  if (!plugin.entrypointCode) {
    return {
      ok: false,
      pluginId,
      backendUsed: 'none',
      durationMs: 0,
      stdout: '',
      error: 'A plugin nem tartalmaz futtatható sandbox_js kódot.',
      code: 'NO_ENTRYPOINT',
    };
  }

  markModuleLoaded(plugin.id);
  const t0 = Date.now();
  const res = measureOperationSync(`plugin:${plugin.id}`, 'plugin_sandbox', () =>
    runStrictJsSandbox({
      userCode: plugin.entrypointCode!,
      inputData,
      timeoutMs: 2500,
      _testBackendOverride: testHooks?._testBackendOverride,
      _testMockExecutor: testHooks?._testMockExecutor,
    })
  );
  const durationMs = Math.max(1, Date.now() - t0);

  if (res.ok) {
    updateState((draft) => {
      const target = (draft.platformPlugins || []).find((p) => p.id === pluginId);
      if (target) target.lastRunAt = new Date().toISOString();
    });
    publishPlatformEvent('plugin:executed', 'pluginManager', { id: plugin.id, ok: true });
    return {
      ok: true,
      pluginId: plugin.id,
      backendUsed: res.isolationMode,
      durationMs,
      stdout: JSON.stringify({ value: res.value, logs: res.logs }),
      stderr: res.stderr,
    };
  }

  publishPlatformEvent('plugin:executed', 'pluginManager', {
    id: plugin.id,
    ok: false,
    code: res.code,
  });
  return {
    ok: false,
    pluginId: plugin.id,
    backendUsed: res.isolationMode,
    durationMs,
    stdout: '',
    stderr: res.stderr,
    error: res.error,
    code: res.code,
  };
}
