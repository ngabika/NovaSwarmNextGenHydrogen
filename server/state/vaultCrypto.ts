import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const CURRENT_SCHEMA_VERSION = 14;

export function getDataDir(): string {
  return process.env.NOVASWARM_DATA_DIR?.trim() || process.cwd();
}

export function getStatePath(): string {
  return path.join(getDataDir(), '.state.json');
}

export function getConfigPath(): string {
  return path.join(getDataDir(), '.config.json');
}

export function getSecretsPath(): string {
  return path.join(getDataDir(), '.secrets.vault.json');
}

export function getSecretsKeyPath(): string {
  return path.join(getDataDir(), '.secrets.key');
}

export function getAuditJsonlPath(): string {
  return (
    process.env.NOVASWARM_AUDIT_JSONL_PATH?.trim() || path.join(getDataDir(), 'audit-chain.jsonl')
  );
}

export let cachedMasterKeyHex: string | null = null;
export let cachedMasterKeyFilePath: string | null = null;

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function normalizePasswordInput(raw: string): string {
  return String(raw ?? '')
    .normalize('NFC')
    .trim();
}

/** Legacy deterministic KDF kept read-only for migrating pre-audit vaults */
export function getLegacyDeterministicVaultKey(): Buffer {
  const seed = `${os.hostname()}:${os.userInfo().username}:${getDataDir()}:novaswarm-vault-v1`;
  return crypto.createHash('sha256').update(seed).digest();
}

/** Random 256-bit local master key stored with mode 0600 (or NOVASWARM_MASTER_KEY env) */
export function getMasterKeyMaterial(): string {
  const envKey = process.env.NOVASWARM_MASTER_KEY?.trim();
  if (envKey && envKey.length >= 16) return envKey;
  const keyPath = getSecretsKeyPath();
  if (cachedMasterKeyHex && cachedMasterKeyFilePath === keyPath) return cachedMasterKeyHex;

  try {
    if (fs.existsSync(keyPath)) {
      const raw = fs.readFileSync(keyPath, 'utf8').trim();
      if (/^[0-9a-f]{32,}$/i.test(raw)) {
        try {
          fs.chmodSync(keyPath, 0o600);
        } catch {
          // ignore on non-POSIX FS
        }
        cachedMasterKeyHex = raw;
        cachedMasterKeyFilePath = keyPath;
        return cachedMasterKeyHex;
      }
    }
    const generated = crypto.randomBytes(32).toString('hex');
    atomicWriteFileSync(keyPath, `${generated}\n`);
    cachedMasterKeyHex = generated;
    cachedMasterKeyFilePath = keyPath;
    return generated;
  } catch {
    cachedMasterKeyHex = crypto.randomBytes(32).toString('hex');
    cachedMasterKeyFilePath = keyPath;
    return cachedMasterKeyHex;
  }
}

export function getAuditHmacKey(): Buffer {
  return crypto
    .createHmac('sha256', getMasterKeyMaterial())
    .update('novaswarm-audit-hmac-v1')
    .digest();
}

export function encryptSecret(plaintext: string): string {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(getMasterKeyMaterial(), salt, 32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v2:${salt.toString('hex')}:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(payload: string): string {
  if (!payload) return '';
  const parts = payload.split(':');
  if (parts[0] === 'v2' && parts.length === 5) {
    const [, saltHex, ivHex, tagHex, dataHex] = parts;
    if (!saltHex || !ivHex || !tagHex || !dataHex) return '';
    const key = crypto.scryptSync(getMasterKeyMaterial(), Buffer.from(saltHex, 'hex'), 32);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  }

  // Legacy 3-part format fallback
  const [ivHex, tagHex, dataHex] = parts;
  if (!ivHex || !tagHex || !dataHex) return '';
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getLegacyDeterministicVaultKey(),
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
  return decrypted.toString('utf8');
}

export function maskSecret(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length <= 8) return '****';
  return `${trimmed.slice(0, 4)}...${trimmed.slice(-4)}`;
}

/** Atomic write: writes to temp file in same directory and renames over target */
export function atomicWriteFileSync(targetPath: string, content: string): void {
  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, content, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, targetPath);
}

export interface SecretVault {
  providerKeys: Record<string, string>;
  mcpCredentials: Record<string, string>;
  telegramBotToken?: string;
  agentTelegramTokens?: Record<string, string>;
  channelSecrets?: Record<string, string>;
  channelBotTokens?: Record<string, string>;
  federationTokens?: Record<string, string>;
  googleOAuthTokens?: string;
  webAuthPasswordHash?: string;
  webSessionSecret?: string;
  namedSecrets?: Record<string, string>;
  deviceCredentials?: Record<string, string>;
  scopedApiTokenHashes?: Record<string, string>;
}

export function loadSecretVault(): SecretVault {
  const secretsPath = getSecretsPath();
  if (!fs.existsSync(secretsPath)) {
    return { providerKeys: {}, mcpCredentials: {} };
  }
  try {
    return JSON.parse(fs.readFileSync(secretsPath, 'utf8')) as SecretVault;
  } catch {
    return { providerKeys: {}, mcpCredentials: {} };
  }
}

export function saveSecretVault(vault: SecretVault): void {
  atomicWriteFileSync(getSecretsPath(), JSON.stringify(vault, null, 2));
}

export function exportVaultBundleForEncryptedBackup(): {
  vault: SecretVault;
  masterKeyHex: string;
} {
  return {
    vault: loadSecretVault(),
    masterKeyHex: getMasterKeyMaterial(),
  };
}

export function restoreVaultBundleFromEncryptedBackup(bundle: {
  vault?: SecretVault | Record<string, unknown>;
  masterKeyHex?: string;
}): void {
  if (!bundle || typeof bundle !== 'object' || Array.isArray(bundle)) {
    throw new Error('Érvénytelen titkosított széf-csomag (bundle objektum szükséges).');
  }
  if (!bundle.vault || typeof bundle.vault !== 'object' || Array.isArray(bundle.vault)) {
    throw new Error('Hiányzó vagy sérült széf-objektum a mentésben.');
  }
  const v = bundle.vault as Partial<SecretVault>;
  if (
    (v.providerKeys !== undefined &&
      (typeof v.providerKeys !== 'object' ||
        v.providerKeys === null ||
        Array.isArray(v.providerKeys))) ||
    (v.mcpCredentials !== undefined &&
      (typeof v.mcpCredentials !== 'object' ||
        v.mcpCredentials === null ||
        Array.isArray(v.mcpCredentials)))
  ) {
    throw new Error('Érvénytelen providerKeys vagy mcpCredentials szerkezet a mentésben.');
  }
  if (bundle.masterKeyHex !== undefined) {
    if (
      typeof bundle.masterKeyHex !== 'string' ||
      !/^[0-9a-f]{32,}$/i.test(bundle.masterKeyHex.trim())
    ) {
      throw new Error('Érvénytelen mesterkulcs formátum a mentésben.');
    }
  }
  if (bundle.masterKeyHex && !process.env.NOVASWARM_MASTER_KEY?.trim()) {
    atomicWriteFileSync(getSecretsKeyPath(), `${bundle.masterKeyHex.trim()}\n`);
    cachedMasterKeyHex = bundle.masterKeyHex.trim();
    cachedMasterKeyFilePath = getSecretsKeyPath();
  }
  saveSecretVault({
    ...v,
    providerKeys: v.providerKeys || {},
    mcpCredentials: v.mcpCredentials || {},
  });
}
