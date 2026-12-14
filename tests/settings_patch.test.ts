import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyGenericSettingsPatch,
  READONLY_SETTINGS_KEYS,
  SPECIAL_SETTINGS_KEYS,
  validateSettingsPatch,
} from '../server/routes/settingsPatch';
import { SECURITY_CRITICAL_SETTINGS_KEYS } from '../server/security/autonomyProfile';
import { createDefaultSettings } from '../server/state/store';

// Regression tests for the night-test settings PATCH findings (points 1, 13, 15):
// no settings key may be silently dropped or silently accept invalid values.

const SIX_KEYS = [
  'digitalDetoxMode',
  'autoInjectFactVault',
  'autoExtractActionItems',
  'localErrorReporterEnabled',
  'scopedApiTokensEnabled',
  'outboundToolAllowlistEnabled',
] as const;

const NINETEEN_KEYS: Record<string, unknown> = {
  telegramSilentNight: true,
  autoSecurityUpdatesEnabled: true,
  cpuLoadThrottleThreshold: 77,
  heavyModuleLimit: 9,
  scheduledSelfTestHours: 12,
  secretRotationMaxAgeDays: 45,
  attackSimScheduleHours: 72,
  zramTargetMb: 512,
  memoryStaleAfterDays: 21,
  deadManSwitchDays: 14,
  agentTemperatureBias: 0.2,
  telegramDigestTime: '08:15',
  defaultResponseTone: 'direct',
  uiFontScale: 'large',
  performanceProfileMode: 'performance',
  routingPreset: 'eco',
  supervisorStrictness: 'paranoid',
  defaultPreset: 'deep',
  externalBackupType: 'usb_mount',
};

test('settings patch: the 6 silently dropped boolean keys now apply', () => {
  const settings = createDefaultSettings();
  for (const key of SIX_KEYS) {
    const target = !(settings as unknown as Record<string, unknown>)[key];
    const validation = validateSettingsPatch({ [key]: target }, settings);
    assert.deepEqual(validation.invalidKeys, [], key);
    assert.deepEqual(validation.readonlyKeys, [], key);
    const applied = applyGenericSettingsPatch(settings, { [key]: target });
    assert.ok(applied.includes(key), key);
    assert.equal((settings as unknown as Record<string, unknown>)[key], target, key);
  }
});

test('settings patch: the 19 night-audit keys now apply with valid values', () => {
  const settings = createDefaultSettings();
  const validation = validateSettingsPatch(NINETEEN_KEYS, settings);
  assert.deepEqual(validation.invalidKeys, []);
  assert.deepEqual(validation.readonlyKeys, []);
  const applied = applyGenericSettingsPatch(settings, NINETEEN_KEYS);
  for (const [key, value] of Object.entries(NINETEEN_KEYS)) {
    assert.ok(applied.includes(key), key);
    assert.equal((settings as unknown as Record<string, unknown>)[key], value, key);
  }
});

test('settings patch: every boolean settings key is applicable (no silent drops)', () => {
  const settings = createDefaultSettings();
  const record = settings as unknown as Record<string, unknown>;
  const booleanKeys = Object.keys(record).filter((k) => typeof record[k] === 'boolean');
  assert.ok(booleanKeys.length >= 100, `expected >=100 boolean keys, got ${booleanKeys.length}`);
  for (const key of booleanKeys) {
    if (READONLY_SETTINGS_KEYS.has(key) || SPECIAL_SETTINGS_KEYS.has(key)) continue;
    const target = !record[key];
    const validation = validateSettingsPatch({ [key]: target }, settings);
    assert.deepEqual(validation.invalidKeys, [], key);
    const applied = applyGenericSettingsPatch(settings, { [key]: target });
    assert.ok(applied.includes(key), `boolean key not applied: ${key}`);
    assert.equal(record[key], target, key);
  }
});

test('settings patch: every number/string settings key validates and applies', () => {
  const settings = createDefaultSettings();
  const record = settings as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(record)) {
    if (READONLY_SETTINGS_KEYS.has(key) || SPECIAL_SETTINGS_KEYS.has(key)) continue;
    if (typeof value === 'number') {
      const target = value + 1;
      const validation = validateSettingsPatch({ [key]: target }, settings);
      assert.deepEqual(validation.invalidKeys, [], key);
      assert.ok(applyGenericSettingsPatch(settings, { [key]: target }).includes(key), key);
      assert.equal(record[key], target, key);
    } else if (typeof value === 'string' && value.length > 0) {
      // enum/time keys are covered separately; free strings must apply
      const validation = validateSettingsPatch({ [key]: value }, settings);
      assert.deepEqual(validation.invalidKeys, [], key);
    }
  }
});

test('settings patch: derived/readonly keys are rejected, not silently 200', () => {
  const settings = createDefaultSettings();
  const derived: Record<string, unknown> = {
    onboardingCompleted: !settings.onboardingCompleted,
    killSwitchActive: !settings.killSwitchActive,
    telegramHasToken: !settings.telegramHasToken,
    cloudBackupGoogleDriveConnected: !settings.cloudBackupGoogleDriveConnected,
    webAuthHasPassword: !settings.webAuthHasPassword,
    braveHasKey: !settings.braveHasKey,
    homeAssistantHasToken: !settings.homeAssistantHasToken,
    hasExternalBackupPassword: !settings.hasExternalBackupPassword,
    healthDietProfileConfigured: !settings.healthDietProfileConfigured,
    dailySpendUsd: 999,
    dailySpendDate: '1999-01-01',
    providerOrder: ['ollama'],
    modelBlocklist: ['x'],
  };
  const validation = validateSettingsPatch(derived, settings);
  for (const key of Object.keys(derived)) {
    assert.ok(validation.readonlyKeys.includes(key), `expected readonly: ${key}`);
  }
  const applied = applyGenericSettingsPatch(settings, derived);
  assert.deepEqual(applied, []);
});

test('settings patch: invalid values fail loudly', () => {
  const settings = createDefaultSettings();
  const invalid: Record<string, unknown> = {
    adaptiveVerbosity: 'detailed',
    themeMode: 'neon',
    language: 'xx',
    morningBriefTime: '25:99',
    telegramDigestTime: '8:15',
    dailyCostLimitUsd: -5,
    monthlyBudgetAlertUsd: -1,
    maxToolSteps: 0,
    telegramEnabled: 'yes',
    cpuLoadThrottleThreshold: 'high',
    routingPreset: 'turbo',
    defaultPreset: 'medium',
    externalBackupType: 'ftp',
    uiFontScale: 'huge',
    supervisorStrictness: 'lax',
    performanceProfileMode: 'max',
    defaultResponseTone: 'rude',
  };
  const validation = validateSettingsPatch(invalid, settings);
  for (const key of Object.keys(invalid)) {
    assert.ok(validation.invalidKeys.includes(key), `expected invalid: ${key}`);
  }
});

test('settings patch: valid enum/time values pass validation', () => {
  const settings = createDefaultSettings();
  const validation = validateSettingsPatch(
    {
      adaptiveVerbosity: 'exhaustive',
      themeMode: 'high_contrast',
      language: 'hu',
      morningBriefTime: '07:00',
      telegramDigestTime: '23:59',
      dailyCostLimitUsd: 0,
      maxToolSteps: 1,
    },
    settings
  );
  assert.deepEqual(validation.invalidKeys, []);
  assert.deepEqual(validation.readonlyKeys, []);
});

test('settings patch: protected keys are security-critical (agent cannot change)', () => {
  for (const key of [
    'hostPermissionsGranted',
    'dailyCostLimitEnabled',
    'telegramEnabled',
    'guardrailsEnabled',
    'webAuthEnabled',
    'fullAutonomousMode',
    'dangerousExecAutoApprove',
    'autoPhoenixSnapshotInFullAutonomy',
    'autoWatchdogRollbackEnabled',
  ]) {
    assert.ok(
      (SECURITY_CRITICAL_SETTINGS_KEYS as readonly string[]).includes(key),
      `expected security-critical: ${key}`
    );
  }
});

test('settings save perf: 50 consecutive state saves stay fast (no 3x backup copy each)', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-perf-'));
  const prev = process.env.NOVASWARM_DATA_DIR;
  process.env.NOVASWARM_DATA_DIR = dir;
  try {
    const store = await import('../server/state/store');
    const state = store.getState();
    // Simulate a large state like the Pi's 7.6 MB .state.json
    (state as unknown as Record<string, unknown>).__perfBlob = 'x'.repeat(2_000_000);
    const start = Date.now();
    for (let i = 0; i < 50; i++) store.saveState(state);
    const elapsed = Date.now() - start;
    assert.ok(elapsed < 10_000, `50 saves took ${elapsed}ms`);
  } finally {
    if (prev === undefined) delete process.env.NOVASWARM_DATA_DIR;
    else process.env.NOVASWARM_DATA_DIR = prev;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
