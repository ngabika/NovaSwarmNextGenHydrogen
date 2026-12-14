import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  FEATURE_MANIFEST,
  MAIN_MENUS,
  MOBILE_PRIMARY_MENU_IDS,
  MODULE_DEFINITIONS,
  getMainMenuForView,
  resolveLegacyRoute,
  type ViewRouteId,
} from '../src/featureManifest';
import { DEFAULT_BOTTOM_BAR_MENUS } from '../src/components/BottomNavBar';
import {
  READONLY_SETTINGS_KEYS,
  buildSettingsPatchPayload,
  isSettingsDirty,
} from '../src/components/settings/settingsPayload';
import {
  getBrowserMediaAvailability,
  getImageGenerationAvailability,
} from '../src/components/settings/mediaAvailability';
import type { Settings } from '../shared/types';

const ROOT = process.cwd();

test('WebUI: pontosan 7 fő szekció, rögzített névvel és sorrendben', () => {
  assert.deepEqual(
    MAIN_MENUS.map((m) => m.labelHu),
    [
      'Beszélgetés',
      'Ágensek',
      'Feladatok',
      'Memória',
      'Automatizmusok',
      'Szolgáltatók és költségek',
      'Rendszer',
    ]
  );
  assert.deepEqual(
    MAIN_MENUS.map((m) => m.id),
    ['chat', 'agents', 'tasks', 'memory', 'automations', 'providers', 'system']
  );
});

test('WebUI: minden menüpont elérhető legfeljebb 2 kattintásra, telefonon is', () => {
  const menuIds = new Set(MAIN_MENUS.map((m) => m.id));
  for (const entry of FEATURE_MANIFEST) {
    assert.ok(menuIds.has(entry.mainMenu), `${entry.id}: ismeretlen szekció ${entry.mainMenu}`);
    assert.ok(entry.clickDepth <= 2, `${entry.id}: clickDepth ${entry.clickDepth} > 2`);
    assert.equal(
      getMainMenuForView(entry.targetView, entry.targetSubTab),
      entry.mainMenu,
      `${entry.id}: a nézet nem a bejegyzés szekciójába tartozik`
    );
    const label = MAIN_MENUS.find((m) => m.id === entry.mainMenu)?.labelHu;
    assert.ok(
      entry.newLocation.startsWith(`${label} >`) || entry.newLocation === label,
      `${entry.id}: newLocation nem a szekcióval kezdődik: ${entry.newLocation}`
    );
  }
  for (const mod of MODULE_DEFINITIONS) {
    assert.ok(menuIds.has(mod.mainMenu), `${mod.id}: ismeretlen szekció`);
  }
  // Minden szekciónak van legalább egy modulja és egy menüpontja.
  for (const menu of MAIN_MENUS) {
    assert.ok(
      MODULE_DEFINITIONS.some((m) => m.mainMenu === menu.id),
      `${menu.id}: nincs modul`
    );
    assert.ok(
      FEATURE_MANIFEST.some((e) => e.mainMenu === menu.id),
      `${menu.id}: nincs menüpont`
    );
  }
  // Telefon: 4 elsődleges + Több lap a maradék 3-mal = mind a 7 elérhető.
  assert.deepEqual(MOBILE_PRIMARY_MENU_IDS, ['chat', 'agents', 'tasks', 'memory']);
  const moreIds = MAIN_MENUS.map((m) => m.id).filter((id) => !MOBILE_PRIMARY_MENU_IDS.includes(id));
  assert.deepEqual(moreIds, ['automations', 'providers', 'system']);
  for (const id of DEFAULT_BOTTOM_BAR_MENUS) assert.ok(menuIds.has(id));
  // Minden nézet besorolható valamelyik szekcióba.
  const views: ViewRouteId[] = [
    'overview',
    'swarm',
    'agents',
    'memory',
    'workbench',
    'terminal',
    'ecosystem',
    'models',
    'mcp',
    'autonomy',
    'system',
    'settings',
    'modules',
  ];
  for (const view of views) assert.ok(menuIds.has(getMainMenuForView(view)), view);
  assert.equal(getMainMenuForView('memory'), 'memory');
  assert.equal(getMainMenuForView('workbench'), 'tasks');
  assert.equal(getMainMenuForView('models'), 'providers');
  assert.equal(getMainMenuForView('settings'), 'system');
});

test('WebUI: régi deep linkek továbbra is feloldódnak az új szekciókba', () => {
  assert.equal(resolveLegacyRoute('#today')?.mainMenu, 'chat');
  assert.equal(resolveLegacyRoute('#tools_home')?.mainMenu, 'tasks');
  assert.equal(resolveLegacyRoute('#models_keys')?.mainMenu, 'providers');
  assert.equal(resolveLegacyRoute('#system_security')?.mainMenu, 'system');
  assert.equal(resolveLegacyRoute('#memory')?.mainMenu, 'memory');
  assert.equal(resolveLegacyRoute('#settings')?.targetView, 'settings');
});

test('SettingsView: szekciónként külön fájl, egy fájl sem hosszabb 1000 sornál', () => {
  const files = [
    'src/components/SettingsView.tsx',
    ...fs
      .readdirSync(path.join(ROOT, 'src/components/settings'))
      .filter((f) => f.endsWith('.tsx'))
      .map((f) => `src/components/settings/${f}`),
  ];
  assert.ok(files.length >= 7, 'Legalább 6 szekciófájl + a SettingsView kell');
  for (const file of files) {
    const lines = fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n').length;
    assert.ok(lines <= 1000, `${file}: ${lines} sor > 1000`);
  }
});

test('Beállítások: beszédes csoportok, nincs Haladó A/B/C/D, látható mentés-visszajelzés', () => {
  const settingsSrc = [
    'src/components/SettingsView.tsx',
    ...fs
      .readdirSync(path.join(ROOT, 'src/components/settings'))
      .map((f) => `src/components/settings/${f}`),
  ]
    .map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8'))
    .join('\n');
  assert.equal(/Haladó [ABCD]\b/.test(settingsSrc), false);
  assert.equal(settingsSrc.includes("badgeText={tx('Haladó')}"), false);
  for (const group of ['Hang', 'Telegram', 'Biztonság', 'Mentés', 'Költségkeret', 'Megjelenés']) {
    assert.ok(settingsSrc.includes(group), `Hiányzó beállítási csoport: ${group}`);
  }
  assert.ok(settingsSrc.includes('data-testid="settings-save-bar"'));
  assert.ok(settingsSrc.includes("tx('Mentve')"));
  assert.ok(settingsSrc.includes("tx('Nem mentett módosítások')"));
  assert.ok(settingsSrc.includes('role="alert"'), 'Mentési hiba látható jelzése kell');
});

test('Beállítások: minden kapcsoló pontosan egy helyen, származtatott kulcs nem kapcsoló', () => {
  const dir = path.join(ROOT, 'src/components/settings');
  const src = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.tsx'))
    .map((f) => fs.readFileSync(path.join(dir, f), 'utf8'))
    .join('\n');
  const checkedKeys = [...src.matchAll(/checked=\{(?:Boolean\()?form\.([a-zA-Z0-9_]+)/g)].map(
    (m) => m[1]
  );
  assert.ok(checkedKeys.length >= 50, `Kevés kapcsoló: ${checkedKeys.length}`);
  assert.equal(
    new Set(checkedKeys).size,
    checkedKeys.length,
    `Duplikált kapcsoló: ${checkedKeys.filter((k, i) => checkedKeys.indexOf(k) !== i)}`
  );
  for (const key of READONLY_SETTINGS_KEYS) {
    assert.equal(checkedKeys.includes(key), false, `Származtatott kulcs kapcsolóként: ${key}`);
  }
});

test('Beállítások mentése: payload minden szerkeszthető kulcsot tartalmaz, származtatottat nem', () => {
  const form = {
    language: 'hu',
    telegramEnabled: true,
    ttsEnabled: false,
    dailyCostLimitUsd: 5,
    killSwitchActive: true,
    braveHasKey: true,
    dailySpendUsd: 1.23,
    providerKeys: { gemini: [{ id: 'x' }] },
  } as unknown as Settings;
  const payload = buildSettingsPatchPayload(form, { telegramToken: '  titok  ' });
  assert.equal(payload.telegramEnabled, true);
  assert.equal(payload.ttsEnabled, false);
  assert.equal(payload.dailyCostLimitUsd, 5);
  assert.equal(payload.telegramToken, 'titok');
  for (const key of READONLY_SETTINGS_KEYS) {
    assert.equal(key in payload, false, `Származtatott kulcs a payloadban: ${key}`);
  }
  assert.equal(isSettingsDirty(form, form), false);
  assert.equal(isSettingsDirty({ ...form, telegramEnabled: false } as Settings, form), true);
  // Csak származtatott kulcs változása nem számít nem mentett módosításnak.
  assert.equal(isSettingsDirty({ ...form, dailySpendUsd: 9 } as Settings, form), false);
});

test('Kép/TTS őszinteség: elérhetőség a tényleges állapotot tükrözi', () => {
  assert.deepEqual(getBrowserMediaAvailability(undefined), {
    browserTts: false,
    speechRecognition: false,
  });
  assert.deepEqual(getBrowserMediaAvailability({ speechSynthesis: {} }), {
    browserTts: true,
    speechRecognition: false,
  });
  assert.deepEqual(getBrowserMediaAvailability({ webkitSpeechRecognition: {} }), {
    browserTts: false,
    speechRecognition: true,
  });
  assert.equal(
    getImageGenerationAvailability({ providerKeys: { gemini: [] } } as never),
    'missing_key'
  );
  assert.equal(
    getImageGenerationAvailability({ providerKeys: { gemini: [{ id: 'k' }] } } as never),
    'configured'
  );
  const hangSrc = fs.readFileSync(
    path.join(ROOT, 'src/components/settings/SettingsHangTelegramSection.tsx'),
    'utf8'
  );
  assert.ok(hangSrc.includes('media-availability-note'));
  assert.ok(hangSrc.includes('disabled={!media.browserTts}'));
  assert.ok(hangSrc.includes('disabled={!media.speechRecognition}'));
  assert.ok(hangSrc.includes('Képgenerálás: nem elérhető'));
});
