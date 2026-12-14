import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createInitialState } from '../server/state/store';
import { AutonomyModeSelector, deriveAutonomyMode } from '../src/components/AutonomyModeSelector';
import { CommandPalette } from '../src/components/CommandPalette';
import { ModulesPage } from '../src/components/ModulesPage';
import { OverviewDashboard } from '../src/components/OverviewDashboard';
import { SettingsView } from '../src/components/SettingsView';
import { SwarmChatView } from '../src/components/SwarmChatView';
import { CollapsibleSection } from '../src/components/ui/SharedPrimitives';
import {
  FEATURE_MANIFEST,
  MAIN_MENUS,
  MODULE_DEFINITIONS,
  getMainMenuForView,
  resolveLegacyRoute,
} from '../src/featureManifest';
import { LocaleProvider } from '../src/locales/translations';
import {
  DEFAULT_TODAY_QUICK_ACTIONS,
  getFavoriteFeatureIds,
  getHiddenModules,
  getRecentFeatureIds,
  getTodayQuickActionOrder,
  getUiComplexityMode,
  migrateLegacyUiPreferences,
  moveTodayQuickAction,
  pushRecentFeatureId,
  resetHiddenModules,
  setModuleHidden,
  setUiComplexityMode,
  toggleFavoriteFeatureId,
  type StorageLike,
} from '../src/utils/uiPrefs';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

function wrapHu(node: React.ReactElement): string {
  return renderToStaticMarkup(React.createElement(LocaleProvider, { lang: 'hu', children: node }));
}

test('deriveAutonomyMode classifies safe, autonomous, full, and custom combinations', () => {
  assert.equal(deriveAutonomyMode(undefined), 'safe');
  assert.equal(
    deriveAutonomyMode({
      hostPermissionsGranted: false,
      fullAutonomousMode: false,
      dangerousExecAutoApprove: false,
      fullAutonomyProfileEnabled: false,
      totalAutonomyEnabled: false,
    }),
    'safe'
  );
  assert.equal(
    deriveAutonomyMode({
      hostPermissionsGranted: true,
      fullAutonomousMode: true,
      dangerousExecAutoApprove: false,
      fullAutonomyProfileEnabled: false,
      totalAutonomyEnabled: false,
    }),
    'autonomous'
  );
  assert.equal(
    deriveAutonomyMode({
      hostPermissionsGranted: true,
      fullAutonomousMode: true,
      dangerousExecAutoApprove: true,
      fullAutonomyProfileEnabled: true,
      totalAutonomyEnabled: false,
    }),
    'full'
  );
  assert.equal(
    deriveAutonomyMode({
      hostPermissionsGranted: true,
      fullAutonomousMode: true,
      dangerousExecAutoApprove: true,
      fullAutonomyProfileEnabled: false,
      totalAutonomyEnabled: true,
    }),
    'full'
  );
  assert.equal(
    deriveAutonomyMode({
      hostPermissionsGranted: true,
      fullAutonomousMode: false,
      dangerousExecAutoApprove: false,
      fullAutonomyProfileEnabled: false,
      totalAutonomyEnabled: false,
    }),
    'custom'
  );
});

test('uiPrefs persists complexity, module visibility locks, favorites, recents, quick-action order, and legacy migration', () => {
  const storage = createMemoryStorage({
    novaswarm_active_tab: 'system:b5_migrate',
    novaswarm_favorites: JSON.stringify(['models', 'ecosystem:smarthome']),
    novaswarm_recent_tabs: JSON.stringify(['workbench']),
  });

  // Legacy migration
  const mig = migrateLegacyUiPreferences(storage);
  assert.equal(mig.migrated, true);
  assert.equal(mig.initialRoute?.mainMenu, 'system');
  assert.equal(mig.initialRoute?.targetView, 'system');
  assert.equal(mig.initialRoute?.targetSubTab, 'b5_migrate');
  assert.deepEqual(getFavoriteFeatureIds(storage), ['models', 'ecosystem:smarthome']);
  assert.deepEqual(getRecentFeatureIds(storage), ['workbench:missions']);

  // Second migration call is idempotent and does not clobber v2 data
  toggleFavoriteFeatureId('agents', storage);
  const mig2 = migrateLegacyUiPreferences(storage);
  assert.equal(mig2.migrated, false);
  assert.equal(getFavoriteFeatureIds(storage).includes('agents'), true);

  // Complexity mode
  assert.equal(getUiComplexityMode(storage), 'simple');
  setUiComplexityMode('advanced', storage);
  assert.equal(getUiComplexityMode(storage), 'advanced');

  // Module hiding respects locked modules (mod-today, mod-settings)
  setModuleHidden('mod-today', true, storage);
  setModuleHidden('mod-settings', true, storage);
  assert.deepEqual(getHiddenModules(storage), []);
  setModuleHidden('mod-chat', true, storage);
  setModuleHidden('mod-memory', true, storage);
  assert.deepEqual(getHiddenModules(storage), ['mod-chat', 'mod-memory']);
  resetHiddenModules(storage);
  assert.deepEqual(getHiddenModules(storage), []);

  // Recents push deduplicates and puts newest first
  pushRecentFeatureId('feat-a', storage);
  pushRecentFeatureId('feat-b', storage);
  pushRecentFeatureId('feat-a', storage);
  assert.deepEqual(getRecentFeatureIds(storage).slice(0, 2), ['feat-a', 'feat-b']);

  // Quick action reordering
  const initialOrder = getTodayQuickActionOrder(storage);
  assert.deepEqual(initialOrder, DEFAULT_TODAY_QUICK_ACTIONS);
  const moved = moveTodayQuickAction(initialOrder, initialOrder[1], 'up', storage);
  assert.equal(moved[0], initialOrder[1]);
  assert.equal(moved[1], initialOrder[0]);
  assert.deepEqual(getTodayQuickActionOrder(storage), moved);
});

test('resolveLegacyRoute and getMainMenuForView preserve deep links across old tabs and hashes', () => {
  assert.deepEqual(resolveLegacyRoute('#settings'), {
    mainMenu: 'system',
    targetView: 'settings',
    targetSubTab: undefined,
    targetInnerTab: undefined,
  });
  assert.deepEqual(resolveLegacyRoute('?tab=models'), {
    mainMenu: 'providers',
    targetView: 'models',
    targetSubTab: undefined,
    targetInnerTab: undefined,
  });
  assert.deepEqual(resolveLegacyRoute('system:b5_migrate'), {
    mainMenu: 'system',
    targetView: 'system',
    targetSubTab: 'b5_migrate',
    targetInnerTab: undefined,
  });
  assert.deepEqual(resolveLegacyRoute('Batch5'), {
    mainMenu: 'system',
    targetView: 'system',
    targetSubTab: 'b5_migrate',
  });
  assert.deepEqual(resolveLegacyRoute('ecosystem:smarthome'), {
    mainMenu: 'tasks',
    targetView: 'ecosystem',
    targetSubTab: 'smarthome',
    targetInnerTab: undefined,
  });
  assert.deepEqual(resolveLegacyRoute('ecosystem:workflows'), {
    mainMenu: 'automations',
    targetView: 'ecosystem',
    targetSubTab: 'workflows',
    targetInnerTab: undefined,
  });

  assert.equal(getMainMenuForView('ecosystem', 'smarthome'), 'tasks');
  assert.equal(getMainMenuForView('ecosystem', 'workflows'), 'automations');
  assert.equal(getMainMenuForView('swarm'), 'chat');
  assert.equal(getMainMenuForView('agents'), 'agents');
  assert.equal(MAIN_MENUS.length, 7);
});

test('CollapsibleSection renders collapsed by default and opens when forceOpen is true', () => {
  const closedHtml = wrapHu(
    React.createElement(CollapsibleSection, {
      title: 'Haladó Teszt Szekció',
      badgeText: 'Haladó',
      defaultOpen: false,
      forceOpen: false,
      children: React.createElement('div', null, 'REJTETT_BELSO_TARTALOM'),
    })
  );
  assert.ok(closedHtml.includes('Haladó Teszt Szekció'));
  assert.ok(closedHtml.includes('Haladó'));
  assert.ok(closedHtml.includes('aria-expanded="false"'));
  assert.equal(closedHtml.includes('REJTETT_BELSO_TARTALOM'), false);

  const openHtml = wrapHu(
    React.createElement(CollapsibleSection, {
      title: 'Haladó Teszt Szekció',
      badgeText: 'Haladó',
      defaultOpen: false,
      forceOpen: true,
      children: React.createElement('div', null, 'LATHATO_BELSO_TARTALOM'),
    })
  );
  assert.ok(openHtml.includes('aria-expanded="true"'));
  assert.ok(openHtml.includes('LATHATO_BELSO_TARTALOM'));
});

test('ModulesPage renders all 13 modules, locked badge, hidden counters, and reset button', () => {
  const html = wrapHu(
    React.createElement(ModulesPage, {
      hiddenModules: ['mod-chat', 'mod-memory'],
      onToggleModule: () => {},
      onResetAll: () => {},
      onOpenModule: () => {},
      onOpenSearch: () => {},
    })
  );
  assert.equal(MODULE_DEFINITIONS.length, 13);
  const decodedHtml = html.replace(/&amp;/g, '&');
  for (const mod of MODULE_DEFINITIONS) {
    assert.ok(decodedHtml.includes(mod.nameHu), `Missing module ${mod.nameHu}`);
  }
  assert.ok(html.includes('Alap modul'));
  assert.ok(html.includes('Összes modul megjelenítése'));
  assert.ok(html.includes('Elrejtett'));
  assert.ok(html.includes('Látható'));
});

test('AutonomyModeSelector renders Biztonságos, Önálló, Teljes options and radio states', () => {
  const baseState = createInitialState();
  const safeHtml = wrapHu(
    React.createElement(AutonomyModeSelector, {
      settings: {
        ...baseState.settings,
        hostPermissionsGranted: false,
        fullAutonomousMode: false,
        dangerousExecAutoApprove: false,
        fullAutonomyProfileEnabled: false,
        totalAutonomyEnabled: false,
      },
      onRefreshState: async () => {},
      onOpenAdvancedSettings: () => {},
    })
  );
  assert.ok(safeHtml.includes('Autonómia-mód Választó'));
  assert.ok(safeHtml.includes('Biztonságos'));
  assert.ok(safeHtml.includes('Önálló'));
  assert.ok(safeHtml.includes('Teljes'));
  assert.ok(safeHtml.includes('Finomhangolás (Haladó)'));

  const customHtml = wrapHu(
    React.createElement(AutonomyModeSelector, {
      settings: {
        ...baseState.settings,
        hostPermissionsGranted: true,
        fullAutonomousMode: false,
      },
      onRefreshState: async () => {},
    })
  );
  assert.ok(customHtml.includes('Aktív mód: Egyéni'));
});

test('CommandPalette renders FEATURE_MANIFEST entries and marks hidden modules as elrejtett', () => {
  const baseState = createInitialState();
  const html = wrapHu(
    React.createElement(CommandPalette, {
      open: true,
      onClose: () => {},
      agents: baseState.agents,
      templates: baseState.promptTemplates,
      memories: baseState.memories,
      kanban: baseState.kanban,
      hiddenModules: ['mod-chat'],
      onNavigate: () => {},
      onApplyTemplate: () => {},
      onQuickAction: () => {},
    })
  );
  assert.ok(FEATURE_MANIFEST.length >= 25);
  assert.ok(html.includes('Swarm Chat'));
  assert.ok(html.includes('elrejtett'));
});

test('OverviewDashboard renders Ma Home layout, 5-tile strip, Attention, and Emergency Stop', () => {
  const state = createInitialState();
  const html = wrapHu(
    React.createElement(OverviewDashboard, {
      state,
      hardware: null,
      uiMode: 'simple',
      onNavigate: () => {},
      onRefreshState: async () => {},
    })
  );
  assert.ok(html.includes('Ma — Helyzetkép és Teendők'));
  assert.ok(html.includes('Mi kér figyelmet'));
  assert.ok(html.includes('Gyors műveletek'));
  assert.ok(html.includes('Autonómia állapot'));
  assert.ok(html.includes('Vészleállító (/stop)'));
});

test('SettingsView renders Basic fields, Search bar, descriptive thematic sections, and Operator Password controls', () => {
  const state = createInitialState();
  const html = wrapHu(
    React.createElement(SettingsView, {
      settings: state.settings,
      uiComplexityMode: 'simple',
      onOpenAutonomyCenter: () => {},
      onRefreshState: async () => {},
    })
  );
  assert.ok(html.includes('Alap beállítások'));
  assert.ok(html.includes('Keresés a beállításokban'));
  assert.ok(html.includes('Hang, Telegram és integrációk'));
  assert.ok(html.includes('Biztonság és autonómia'));
  assert.ok(html.includes('Rendszer, hardver és válaszstílus'));
  assert.ok(html.includes('Mentés, okos funkciók és MCP'));
  assert.ok(html.includes('data-testid="settings-save-bar"'));
  assert.ok(html.includes('Mentve'));
  assert.equal(html.includes('Haladó A'), false);
  assert.ok(html.includes('id="set-theme-mode"'));
  assert.ok(html.includes('id="set-tg-chat"'));
  assert.ok(html.includes('id="operator-password-input"'));
});

test('SwarmChatView renders inline Chat Műveleti Kártyák above composer', () => {
  const state = createInitialState();
  const html = wrapHu(
    React.createElement(SwarmChatView, {
      agents: state.agents,
      threads: state.threads,
      messages: state.messages,
      kanban: state.kanban,
      ideas: state.ideas,
      promptTemplates: state.promptTemplates,
      artifacts: state.artifacts,
      settings: state.settings,
      onNavigate: () => {},
      onRefreshState: async () => {},
    })
  );
  assert.ok(html.includes('Kulcsok és Kvóta'));
  assert.ok(html.includes('Okosotthon / LAN'));
  assert.ok(html.includes('Reggeli Állapot / Doktor'));
});
