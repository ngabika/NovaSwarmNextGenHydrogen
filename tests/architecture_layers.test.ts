import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { maskIdentifiers } from '../server/core/trust';
import { migrateStateNonDestructive } from '../server/state/store';

const ROOT = process.cwd();

function importsOf(file: string): string[] {
  const src = fs.readFileSync(file, 'utf8');
  return [...src.matchAll(/from\s+['"](\.[^'"]+)['"]/g)].map((m) => m[1]);
}

test('architecture: core layer never imports ui/channels/routes', () => {
  const coreDir = path.join(ROOT, 'server/core');
  for (const name of fs.readdirSync(coreDir)) {
    if (!name.endsWith('.ts')) continue;
    for (const imp of importsOf(path.join(coreDir, name))) {
      assert.ok(
        !/(^|\/)(channels|routes|components)(\/|$)/.test(imp) && !imp.includes('src/'),
        `server/core/${name} must not import ${imp}`
      );
    }
  }
});

test('architecture: new layer files stay under 1000 lines', () => {
  for (const rel of [
    'server/core/config.ts',
    'server/core/permissions.ts',
    'server/core/trust.ts',
    'server/providers/budget.ts',
    'server/routes/coreRouter.ts',
    'server/memory/preferences.ts',
  ]) {
    const lines = fs.readFileSync(path.join(ROOT, rel), 'utf8').split('\n').length;
    assert.ok(lines < 1000, `${rel} has ${lines} lines`);
  }
});

test('trust: long identifiers are masked, amounts and dates stay', () => {
  assert.equal(maskIdentifiers('Kötvény GP260251305 rögzítve'), 'Kötvény •••05 rögzítve');
  assert.equal(maskIdentifiers('86 783 Ft, 2026-12-12'), '86 783 Ft, 2026-12-12');
});

test('migration: legacy state loads without data loss', () => {
  const legacy = {
    settings: {
      dailyCostLimitUsd: 20,
      dailySpendUsd: 11.93,
      onboardingCompleted: true,
      telegramEnabled: true,
      telegramChatId: '123',
    },
    memories: [{ id: 'm1', content: 'Tippmix: 500 Ft, min. 10 esemény' }],
    kanban: [{ id: 'k1', title: 'Teszt kártya', status: 'in_progress' }],
    cronTasks: [{ id: 'c1', name: 'Reggeli összefoglaló', cron: '0 7 * * *' }],
    auditLogs: [{ id: 'a1', message: 'régi bejegyzés' }],
  } as never;
  const migrated = migrateStateNonDestructive(legacy);
  assert.equal(migrated.settings.dailyCostLimitUsd, 20);
  assert.equal(migrated.settings.onboardingCompleted, true);
  assert.equal(migrated.memories.length, 1);
  assert.equal(migrated.kanban.length, 1);
  assert.equal(migrated.cronTasks.length, 1);
  assert.equal(migrated.auditLogs.length, 1);
  // New fields get safe defaults instead of crashing.
  assert.equal(typeof migrated.settings.dailySpendUsd, 'number');
});

test('i18n: 7-section menu labels and descriptions exist in every locale', async () => {
  const { LOCALES, SUPPORTED_LANGUAGES, loadAllLocales } =
    await import('../src/locales/translations');
  const { MAIN_MENUS } = await import('../src/featureManifest');
  await loadAllLocales();
  assert.equal(MAIN_MENUS.length, 7);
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
  for (const { code } of SUPPORTED_LANGUAGES) {
    if (code === 'hu') continue;
    const phrases = LOCALES[code].phrases as Record<string, string>;
    for (const menu of MAIN_MENUS) {
      for (const key of [menu.labelHu, menu.shortLabelHu, menu.descriptionHu]) {
        assert.ok(phrases[key]?.trim(), `Missing menu translation ${code}: ${key}`);
        if (key !== 'Memória') assert.notEqual(phrases[key], key, `Untranslated ${code}: ${key}`);
      }
    }
  }
});

test('update: health failure rolls back code and pre-update state backup', () => {
  const sh = fs.readFileSync(path.join(ROOT, 'update.sh'), 'utf8');
  assert.ok(sh.includes('pre-update-'), 'pre-update backup missing');
  assert.ok(sh.includes('git reset --hard "${PREV_COMMIT}"'), 'code rollback missing');
  assert.ok(sh.includes('tar -xzf "${BACKUP_FILE}"'), 'state restore missing');
  assert.ok(sh.includes('/healthz'), 'health check missing');
});
