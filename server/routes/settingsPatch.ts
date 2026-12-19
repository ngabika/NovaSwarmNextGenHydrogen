import type { Settings } from '../../shared/types';
import { CORE_EXTENSIONS } from '../core/extensions';

/**
 * Schema-driven settings PATCH handling.
 *
 * Root cause of the "silent drop" bugs (night test 2026-12-14): the PATCH
 * handler applied settings through a hand-maintained per-key assignment list,
 * so any key missing from that list returned HTTP 200 without changing the
 * value. This module validates and applies every known Settings key
 * generically, based on the current value's type plus explicit enum / range /
 * format rules, so a key can never be silently dropped again: it is either
 * applied, or the request fails with a visible error.
 */

/** Derived/state keys that must never be set through PATCH /settings. */
export const READONLY_SETTINGS_KEYS = new Set([
  'schemaVersion',
  'onboardingCompleted',
  'killSwitchActive',
  'telegramHasToken',
  'braveHasKey',
  'homeAssistantHasToken',
  'routerHasPassword',
  'cloudBackupGoogleDriveConnected',
  'webAuthHasPassword',
  'hasExternalBackupPassword',
  'healthDietProfileConfigured',
  'dailySpendUsd',
  'dailySpendDate',
  'lastDreamingAt',
  'dreamingLastCandidateCount',
  'dreamingLastPromotedCount',
  'providerKeys',
  'providerOrder',
  'modelBlocklist',
  'keyModelMatrix',
  'lastBackupAt',
  'lastBackupLocation',
  'detectedHardwareTier',
  'lastMigrationRecord',
  'ollamaBenchmark',
  'focusGuardUntil',
  'fullAutonomyPreviousFlags',
]);

/**
 * Keys with special handling in the route (secrets, audit side effects,
 * password-gated or tamper-guarded switches). The generic applier must not
 * touch these; the route's explicit code owns them.
 */
export const SPECIAL_SETTINGS_KEYS = new Set([
  'telegramToken',
  'braveSearchKey',
  'homeAssistantToken',
  'routerPassword',
  'externalBackupPassword',
  'externalBackupS3Token',
  'webAuthEnabled',
  'dangerousExecAutoApprove',
  'cameraCloudUploadAllowed',
  'calendarInviteEnabled',
  'financeCloudAiAllowed',
  'healthCloudAiAllowed',
  'familyCloudAiAllowed',
  'familyActiveRole',
  'robotsRespectEnabled',
  'dataCloudAiAllowed',
  'sqlReadOnlyEnforced',
  'integrationsWriteEnabled',
  'privacyLocalOnlySensitive',
  'privacyAutoMaskInbound',
  'riskBasedPostAlertInFullMode',
  'voiceSmartHomeWriteEnabled',
  'downloadManagerAllowExternal',
  'qaMockProvidersEnabled',
]);

export const SETTINGS_ENUM_VALUES: Record<string, readonly string[]> = {
  language: ['hu', 'en', 'de', 'es', 'fr', 'it', 'pt', 'ru', 'zh', 'ja', 'ar'],
  primaryProvider: ['gemini', 'openai', 'anthropic', 'openrouter', 'bedrock', 'ollama'],
  secondaryProvider: ['gemini', 'openai', 'anthropic', 'openrouter', 'bedrock', 'ollama'],
  defaultPreset: ['fast', 'deep', 'precise'],
  backupSchedule: ['manual', 'daily', 'weekly', 'monthly'],
  embeddingMode: ['local_ngram', 'ollama'],
  searchProvider: ['duckduckgo', 'searxng', 'brave'],
  routerAdapterKind: ['', 'sagemcom', 'openwrt', 'unifi', 'mikrotik', 'auto'],
  themeMode: ['light', 'dark', 'high_contrast'],
  supervisorStrictness: ['permissive', 'balanced', 'paranoid'],
  defaultCurrency: ['HUF', 'EUR', 'USD'],
  adaptiveVerbosity: ['concise', 'balanced', 'exhaustive'],
  defaultResponseTone: ['professional', 'friendly', 'direct', 'socratic'],
  externalBackupType: ['none', 'usb_mount', 'ssh_rsync', 's3_compatible'],
  uiFontScale: ['normal', 'large', 'xl'],
  holidayCountry: ['HU'],
  operatingMode: ['normal', 'focus', 'travel', 'emergency', 'chill'],
  performanceProfileMode: ['auto', 'powersave', 'ondemand', 'performance'],
  routingPreset: ['eco', 'balanced', 'max_quality'],
  familyActiveRole: ['owner', 'adult', 'kid', 'guest'],
};

export const SETTINGS_TIME_KEYS = new Set([
  'morningBriefTime',
  'eveningBriefTime',
  'telegramDigestTime',
  'quietHoursStart',
  'dreamingScheduleTime',
  'quietHoursEnd',
  'voiceNightQuietStart',
  'voiceNightQuietEnd',
]);

/** Numeric keys that must be >= 0 (negative values are invalid, not clamped). */
export const SETTINGS_NONNEGATIVE_KEYS = new Set([
  'dailyCostLimitUsd',
  'monthlyBudgetAlertUsd',
  'promptBudgetGuardUsd',
  'electricityPricePerKwh',
  'energyKwhPriceHuf',
  'currencyAlertThresholdHuf',
  'telegramMessageDebounceMs',
  'cpuLoadThrottleThreshold',
  'heavyModuleLimit',
  'scheduledSelfTestHours',
  'secretRotationMaxAgeDays',
  'attackSimScheduleHours',
  'zramTargetMb',
  'memoryStaleAfterDays',
  'deadManSwitchDays',
  'execTimeoutSeconds',
  'longExecTimeoutSeconds',
  'dreamingIdleMinutes',
  'dreamingCostLimitUsd',
  'dreamingTokenLimit',
  'auditLogMaxEntries',
  'retentionDays',
  'kanbanWipLimit',
  'kanbanAgingHours',
  'heartbeatIntervalMinutes',
  'autoUpdateCheckHours',
  'mqttBrokerPort',
  'ollamaNumCtx',
  'ollamaAutoUnloadMinutes',
  'responseCacheTtlSec',
  'nightShiftIntervalMinutes',
  'speedtestIntervalMinutes',
  'digestIntervalMinutes',
  'watchdogTimeoutSeconds',
  'circuitBreakerMaxFailures',
  'circuitBreakerDailyActionCap',
  'hostTdpWatts',
  'integrationsDefaultTimeoutMs',
  'smarthomePresenceHomeDelayMin',
]);

/** Numeric keys with an explicit minimum above zero. */
export const SETTINGS_MINIMUM_VALUES: Record<string, number> = {
  maxToolSteps: 1,
  dailyCostLimitUsd: 0,
  monthlyBudgetAlertUsd: 0,
};

export interface SettingsPatchValidation {
  invalidKeys: string[];
  readonlyKeys: string[];
}

function typeOfValue(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

/**
 * Validate a settings patch against the current settings. Every key present
 * in the patch must either be applicable or produce a visible error:
 * - readonly/derived key with a different value -> readonlyKeys (400)
 * - wrong type, invalid enum, invalid HH:MM time, negative where forbidden
 *   -> invalidKeys (400)
 * Unknown keys are handled by the route (UNKNOWN_SETTINGS_KEY).
 */
export function validateSettingsPatch(
  patch: Record<string, unknown>,
  current: Settings
): SettingsPatchValidation {
  const invalid = new Set<string>();
  const readonly = new Set<string>();
  const currentRecord = current as unknown as Record<string, unknown>;

  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    if (READONLY_SETTINGS_KEYS.has(key)) {
      if (JSON.stringify(value) !== JSON.stringify(currentRecord[key])) readonly.add(key);
      continue;
    }
    if (SPECIAL_SETTINGS_KEYS.has(key)) {
      // SPECIAL keys skip the generic applier, not validation (P11):
      // bool switches must be booleans, secrets strings, enums in range.
      const SECRET_KEYS = new Set([
        'telegramToken',
        'braveSearchKey',
        'homeAssistantToken',
        'routerPassword',
        'externalBackupPassword',
        'externalBackupS3Token',
      ]);
      if (SECRET_KEYS.has(key)) {
        if (typeof value !== 'string') invalid.add(key);
      } else if (SETTINGS_ENUM_VALUES[key]) {
        if (typeof value !== 'string' || !SETTINGS_ENUM_VALUES[key].includes(value)) {
          invalid.add(key);
        }
      } else if (typeof value !== 'boolean') {
        invalid.add(key);
      }
      continue;
    }

    if (key === 'enabledExtensions') {
      const valid = new Set(CORE_EXTENSIONS.map((e) => e.id));
      if (
        !Array.isArray(value) ||
        value.some((v) => typeof v !== 'string' || !valid.has(v as never))
      ) {
        invalid.add(key);
      }
      continue;
    }
    const enumValues = SETTINGS_ENUM_VALUES[key];
    if (enumValues && (typeof value !== 'string' || !enumValues.includes(value))) {
      invalid.add(key);
      continue;
    }
    if (SETTINGS_TIME_KEYS.has(key)) {
      if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value.trim())) {
        invalid.add(key);
      }
      continue;
    }
    if (key === 'timezone' || key === 'dreamingTimezone') {
      // IANA zone names only: an invalid zone (e.g. Mars/Olympus) must be a
      // visible 400, never silently saved (big test 2026-12-18).
      let valid = typeof value === 'string' && value.trim().length > 0;
      if (valid) {
        try {
          new Intl.DateTimeFormat('en-US', { timeZone: (value as string).trim() });
        } catch {
          valid = false;
        }
      }
      if (!valid) invalid.add(key);
      continue;
    }

    const currentValue = currentRecord[key];
    if (currentValue !== undefined && currentValue !== null) {
      const expected = typeOfValue(currentValue);
      const actual = typeOfValue(value);
      if (expected !== actual) {
        invalid.add(key);
        continue;
      }
      if (expected === 'number') {
        const num = value as number;
        if (!Number.isFinite(num)) {
          invalid.add(key);
          continue;
        }
        if (SETTINGS_NONNEGATIVE_KEYS.has(key) && num < 0) invalid.add(key);
        if (/Port$/.test(key) && (!Number.isInteger(num) || num < 1 || num > 65535)) {
          invalid.add(key);
        }
        if (/Percent(age)?$/.test(key) && (num < 0 || num > 100)) invalid.add(key);
        const min = SETTINGS_MINIMUM_VALUES[key];
        if (min !== undefined && num < min) invalid.add(key);
      }
      if (expected === 'array' && Array.isArray(currentValue) && currentValue.length > 0) {
        const itemType = typeOfValue(currentValue[0]);
        if ((value as unknown[]).some((item) => typeOfValue(item) !== itemType)) {
          invalid.add(key);
        }
      }
    } else if (typeof value === 'number' && !Number.isFinite(value)) {
      invalid.add(key);
    }
  }

  return { invalidKeys: [...invalid], readonlyKeys: [...readonly] };
}

/**
 * Apply every applicable patch key generically. Runs before the route's
 * explicit per-key handling, which then re-applies its keys with clamping
 * and side effects. Returns the keys actually applied.
 */
export function applyGenericSettingsPatch(
  settings: Settings,
  patch: Record<string, unknown>
): string[] {
  const applied: string[] = [];
  const record = settings as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    if (READONLY_SETTINGS_KEYS.has(key) || SPECIAL_SETTINGS_KEYS.has(key)) continue;
    if (!(key in record) && !(key in SETTINGS_ENUM_VALUES) && !SETTINGS_TIME_KEYS.has(key)) {
      continue;
    }
    record[key] = value;
    applied.push(key);
  }
  return applied;
}
