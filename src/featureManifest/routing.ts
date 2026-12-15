import { FEATURE_MANIFEST } from './entries';
import type { FeatureManifestEntry, MainMenuId, ViewRouteId } from './definitions';
import { MODULE_DEFINITIONS } from './definitions';

export interface ResolvedRoute {
  mainMenu: MainMenuId;
  targetView: ViewRouteId;
  targetSubTab?: string;
  targetInnerTab?: string;
}

export function getMainMenuForView(targetView: ViewRouteId, targetSubTab?: string): MainMenuId {
  if (targetView === 'overview' || targetView === 'swarm') return 'chat';
  if (targetView === 'agents') return 'agents';
  if (targetView === 'memory') return 'memory';
  if (targetView === 'workbench') return 'tasks';
  if (targetView === 'ecosystem') {
    const personalTabs = new Set([
      'smarthome',
      'habits',
      'expenses',
      'journal',
      'lists_subs',
      'life_portal',
      'life_os_b4',
      'agenda_hub',
      'finance_studio',
      'health_studio',
      'travel_local',
      'family_home',
      'business_suite',
      'integrations_hub',
      'file_sharing',
    ]);
    if (targetSubTab === 'voice_speech') return 'chat';
    return targetSubTab && personalTabs.has(targetSubTab) ? 'tasks' : 'automations';
  }
  if (targetView === 'models' || targetView === 'mcp') return 'providers';
  if (targetView === 'system' && targetSubTab === 'b7_universe') return 'automations';
  return 'system';
}

export function resolveLegacyRoute(rawInput: string | null | undefined): ResolvedRoute | null {
  if (!rawInput) return null;
  let cleaned = rawInput.trim();
  if (!cleaned) return null;

  if (cleaned.startsWith('?') || cleaned.includes('tab=')) {
    const qs = new URLSearchParams(cleaned.replace(/^[#?]+/, ''));
    const tabParam = qs.get('tab') || qs.get('view') || qs.get('menu');
    const subParam = qs.get('sub') || qs.get('subTab') || undefined;
    if (tabParam) {
      const base = resolveLegacyRoute(subParam ? `${tabParam}:${subParam}` : tabParam);
      if (base) return base;
    }
  }

  cleaned = cleaned.replace(/^[#?/]+/, '').toLowerCase();
  if (!cleaned) return null;

  // Check exact manifest id or alias
  for (const item of FEATURE_MANIFEST) {
    if (item.id.toLowerCase() === cleaned) {
      return {
        mainMenu: item.mainMenu,
        targetView: item.targetView,
        targetSubTab: item.targetSubTab,
        targetInnerTab: item.targetInnerTab,
      };
    }
    if (item.legacyAliases?.some((a) => a.toLowerCase() === cleaned)) {
      return {
        mainMenu: item.mainMenu,
        targetView: item.targetView,
        targetSubTab: item.targetSubTab,
        targetInnerTab: item.targetInnerTab,
      };
    }
  }

  // Compound format like system:b5_migrate or workbench:devops
  if (cleaned.includes(':')) {
    const [viewPart, subPart] = cleaned.split(':', 2);
    const matching = FEATURE_MANIFEST.find(
      (f) => f.targetView === viewPart && f.targetSubTab === subPart
    );
    if (matching) {
      return {
        mainMenu: matching.mainMenu,
        targetView: matching.targetView,
        targetSubTab: matching.targetSubTab,
        targetInnerTab: matching.targetInnerTab,
      };
    }
  }

  // Legacy top-level view IDs
  const viewFallbackMap: Record<string, ResolvedRoute> = {
    overview: { mainMenu: 'chat', targetView: 'overview' },
    today: { mainMenu: 'chat', targetView: 'overview' },
    tasks: { mainMenu: 'tasks', targetView: 'workbench', targetSubTab: 'missions' },
    providers: { mainMenu: 'providers', targetView: 'models' },
    swarm: { mainMenu: 'chat', targetView: 'swarm' },
    chat: { mainMenu: 'chat', targetView: 'swarm' },
    agents: { mainMenu: 'agents', targetView: 'agents' },
    memory: { mainMenu: 'memory', targetView: 'memory', targetSubTab: 'memory' },
    workbench: { mainMenu: 'tasks', targetView: 'workbench', targetSubTab: 'missions' },
    tools_home: { mainMenu: 'tasks', targetView: 'workbench', targetSubTab: 'missions' },
    terminal: { mainMenu: 'system', targetView: 'terminal' },
    smarthome: { mainMenu: 'tasks', targetView: 'ecosystem', targetSubTab: 'smarthome' },
    ecosystem: { mainMenu: 'automations', targetView: 'ecosystem', targetSubTab: 'workflows' },
    automations: { mainMenu: 'automations', targetView: 'ecosystem', targetSubTab: 'workflows' },
    models: { mainMenu: 'providers', targetView: 'models' },
    models_keys: { mainMenu: 'providers', targetView: 'models' },
    mcp: { mainMenu: 'providers', targetView: 'mcp' },
    autonomy: { mainMenu: 'system', targetView: 'autonomy' },
    system: { mainMenu: 'system', targetView: 'system', targetSubTab: 'ops' },
    system_security: { mainMenu: 'system', targetView: 'settings' },
    platform: { mainMenu: 'system', targetView: 'system', targetSubTab: 'platform' },
    settings: { mainMenu: 'system', targetView: 'settings' },
    modules: { mainMenu: 'system', targetView: 'modules' },
    batch3: { mainMenu: 'tasks', targetView: 'workbench', targetSubTab: 'devops' },
    batch4: { mainMenu: 'system', targetView: 'system', targetSubTab: 'pi_hw_b4' },
    batch5: { mainMenu: 'system', targetView: 'system', targetSubTab: 'b5_migrate' },
    batch6: { mainMenu: 'system', targetView: 'system', targetSubTab: 'b6_apex' },
    batch7: { mainMenu: 'automations', targetView: 'system', targetSubTab: 'b7_universe' },
    batch8: { mainMenu: 'system', targetView: 'system', targetSubTab: 'b8_omni' },
    batch9: {
      mainMenu: 'system',
      targetView: 'autonomy',
      targetSubTab: 'advanced_autonomy',
    },
    batch10: { mainMenu: 'system', targetView: 'system', targetSubTab: 'qa_studio' },
  };
  return viewFallbackMap[cleaned] || null;
}

export function searchFeatureManifest(query: string): FeatureManifestEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return FEATURE_MANIFEST;
  return FEATURE_MANIFEST.filter(
    (entry) =>
      entry.name.toLowerCase().includes(q) ||
      entry.description.toLowerCase().includes(q) ||
      entry.oldLocation.toLowerCase().includes(q) ||
      entry.newLocation.toLowerCase().includes(q) ||
      entry.component.toLowerCase().includes(q) ||
      entry.targetView.toLowerCase().includes(q) ||
      (entry.legacyAliases || []).some((a) => a.toLowerCase().includes(q)) ||
      entry.keywords.some((k) => k.toLowerCase().includes(q))
  );
}
