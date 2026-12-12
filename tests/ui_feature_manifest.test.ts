import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  FEATURE_MANIFEST,
  INTERNAL_SHELL_COMPONENTS,
  MAIN_MENUS,
  MOBILE_PRIMARY_MENU_IDS,
  MODULE_DEFINITIONS,
  getMainMenuForView,
  resolveLegacyRoute,
  searchFeatureManifest,
} from '../src/featureManifest';

const ROOT = process.cwd();
const COMPONENTS_DIR = path.join(ROOT, 'src', 'components');

test('UI Feature Manifest: unique IDs, valid menus, and max clickDepth <= 3 from Home', () => {
  assert.ok(MAIN_MENUS.length >= 6 && MAIN_MENUS.length <= 7, 'Must have 6–7 main menus');
  assert.equal(
    MOBILE_PRIMARY_MENU_IDS.length,
    4,
    'Mobile bar has 4 primary items + 1 More button = 5 items'
  );

  const ids = new Set<string>();
  const mainMenuIds = new Set(MAIN_MENUS.map((m) => m.id));
  const moduleIds = new Set(MODULE_DEFINITIONS.map((m) => m.id));

  for (const item of FEATURE_MANIFEST) {
    assert.ok(item.id.trim().length > 0, 'Feature id must be non-empty');
    assert.equal(ids.has(item.id), false, `Duplicate feature id: ${item.id}`);
    ids.add(item.id);

    assert.ok(item.name.trim().length > 0, `Missing name for ${item.id}`);
    assert.ok(item.keywords.length > 0, `Missing keywords for ${item.id}`);
    assert.ok(item.description.trim().length > 0, `Missing description for ${item.id}`);
    assert.ok(item.oldLocation.trim().length > 0, `Missing oldLocation for ${item.id}`);
    assert.ok(item.newLocation.trim().length > 0, `Missing newLocation for ${item.id}`);
    assert.ok(mainMenuIds.has(item.mainMenu), `Invalid mainMenu ${item.mainMenu} for ${item.id}`);
    assert.ok(moduleIds.has(item.moduleId), `Invalid moduleId ${item.moduleId} for ${item.id}`);
    assert.ok(
      item.clickDepth >= 0 && item.clickDepth <= 3,
      `Click depth > 3 for ${item.id}: ${item.clickDepth}`
    );
  }
});

test('UI Feature Manifest: every component under src/components/*.tsx is accounted for', () => {
  const referencedComponents = new Set(FEATURE_MANIFEST.map((f) => path.basename(f.component)));
  const internalSet = new Set<string>(INTERNAL_SHELL_COMPONENTS);

  const componentFiles: string[] = [];
  for (const entry of fs.readdirSync(COMPONENTS_DIR, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.tsx')) {
      componentFiles.push(entry.name);
    }
  }

  for (const file of componentFiles) {
    const isTracked = referencedComponents.has(file) || internalSet.has(file);
    assert.equal(
      isTracked,
      true,
      `Component src/components/${file} is not referenced in FEATURE_MANIFEST or INTERNAL_SHELL_COMPONENTS`
    );
  }
});

test('UI Feature Manifest: all legacy views, Batch3-8 labs, and Settings sections remain present and searchable', () => {
  const requiredLegacyTerms = [
    'overview',
    'swarm',
    'workbench',
    'agents',
    'memory',
    'models',
    'mcp',
    'ecosystem',
    'terminal',
    'system',
    'autonomy',
    'settings',
    'batch3',
    'batch4',
    'batch5',
    'batch6',
    'batch7',
    'batch8',
    'home assistant',
    'ollama',
    'sandbox',
    'kanban',
    'obsidian',
    'rag',
    'ssh',
    'docker',
    'lockdown',
  ];

  for (const term of requiredLegacyTerms) {
    const hits = searchFeatureManifest(term);
    assert.ok(
      hits.length > 0,
      `Expected searchFeatureManifest(${JSON.stringify(term)}) to return >= 1 entry`
    );
  }

  // Verify legacy route resolution
  assert.deepEqual(resolveLegacyRoute('#overview'), {
    mainMenu: 'today',
    targetView: 'overview',
    targetSubTab: undefined,
    targetInnerTab: undefined,
  });
  assert.deepEqual(resolveLegacyRoute('?tab=autonomy'), {
    mainMenu: 'system_security',
    targetView: 'autonomy',
    targetSubTab: undefined,
    targetInnerTab: undefined,
  });
  assert.deepEqual(resolveLegacyRoute('#settings'), {
    mainMenu: 'system_security',
    targetView: 'settings',
    targetSubTab: undefined,
    targetInnerTab: undefined,
  });
  assert.deepEqual(resolveLegacyRoute('#smarthome'), {
    mainMenu: 'tools_home',
    targetView: 'ecosystem',
    targetSubTab: 'smarthome',
    targetInnerTab: undefined,
  });
  assert.equal(getMainMenuForView('ecosystem', 'habits'), 'tools_home');
  assert.equal(getMainMenuForView('ecosystem', 'workflows'), 'automations');
});
