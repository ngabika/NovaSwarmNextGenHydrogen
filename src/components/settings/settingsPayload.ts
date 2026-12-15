import type { Settings } from '../../../shared/types';

/**
 * Származtatott / csak olvasható beállítás-kulcsok: ezeket a szerver számolja
 * vagy külön végpont kezeli, ezért kapcsolóként nem jelennek meg, és a
 * PATCH payloadba sem kerülnek bele (különben a mentés hibára futna).
 */
export const READONLY_SETTINGS_KEYS = [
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
  'lastBackupAt',
  'lastBackupLocation',
  'lastHeartbeatAt',
  'lastHeartbeatSummary',
  'lastModelDiscoveryAt',
  'lastNightShiftAt',
  'lastExternalBackupAt',
  'lastExternalBackupStatus',
  'detectedHardwareTier',
  'lastMigrationRecord',
  'fullAutonomyProfileEnabled',
  'fullAutonomyPreviousFlags',
  'totalAutonomyEnabled',
  'lockdownActive',
  'lockdownReason',
  'lockdownActivatedAt',
  // Más képernyőn kezelt komplex állapot: a beállítás-űrlap nem írja felül.
  'providerKeys',
  'manualModelPriority',
  'dashboardWidgets',
] as const;

const READONLY_SET = new Set<string>(READONLY_SETTINGS_KEYS);

export interface SettingsSecretInputs {
  telegramToken?: string;
  braveSearchKey?: string;
  homeAssistantToken?: string;
  routerPassword?: string;
  externalBackupPassword?: string;
  externalBackupS3Token?: string;
}

/** A PATCH /api/settings törzse: minden szerkeszthető kulcs, származtatott nélkül. */
export function buildSettingsPatchPayload(
  form: Settings,
  secrets: SettingsSecretInputs = {}
): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(form)) {
    if (READONLY_SET.has(key)) continue;
    payload[key] = value;
  }
  for (const [key, value] of Object.entries(secrets)) {
    const trimmed = value?.trim();
    if (trimmed) payload[key] = trimmed;
  }
  return payload;
}

/** Van-e nem mentett módosítás a szerkeszthető kulcsok között? */
export function isSettingsDirty(form: Settings, settings: Settings): boolean {
  return (
    JSON.stringify(buildSettingsPatchPayload(form)) !==
    JSON.stringify(buildSettingsPatchPayload(settings))
  );
}
