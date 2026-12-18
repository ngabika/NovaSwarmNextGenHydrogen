import crypto from 'node:crypto';
import fs from 'node:fs';
import {
  decryptSecret,
  encryptSecret,
  getSecretsPath,
  loadSecretVault,
  normalizePasswordInput,
  saveSecretVault,
} from './vaultCrypto';

export function setNamedSecret(name: string, plaintext: string): void {
  const vault = loadSecretVault();
  vault.namedSecrets = vault.namedSecrets ?? {};
  if (plaintext.trim()) {
    vault.namedSecrets[name] = encryptSecret(plaintext.trim());
  } else {
    delete vault.namedSecrets[name];
  }
  saveSecretVault(vault);
}

export function getNamedSecret(name: string): string {
  const vault = loadSecretVault();
  const enc = vault.namedSecrets?.[name];
  return enc ? decryptSecret(enc) : '';
}

export function hasNamedSecret(name: string): boolean {
  const vault = loadSecretVault();
  return Boolean(vault.namedSecrets?.[name]);
}

export function setRawProviderKeySecret(keyId: string, rawKey: string): void {
  const vault = loadSecretVault();
  vault.providerKeys[keyId] = encryptSecret(rawKey.trim());
  saveSecretVault(vault);
}

export function getRawProviderKeySecret(keyId: string): string {
  const vault = loadSecretVault();
  const enc = vault.providerKeys[keyId];
  return enc ? decryptSecret(enc) : '';
}

export function deleteRawProviderKeySecret(keyId: string): void {
  const vault = loadSecretVault();
  delete vault.providerKeys[keyId];
  saveSecretVault(vault);
}

export function setMcpCredentialSecret(mcpId: string, creds: Record<string, string>): void {
  const vault = loadSecretVault();
  vault.mcpCredentials[mcpId] = encryptSecret(JSON.stringify(creds));
  saveSecretVault(vault);
}

export function getMcpCredentialSecret(mcpId: string): Record<string, string> | null {
  const vault = loadSecretVault();
  const enc = vault.mcpCredentials[mcpId];
  if (!enc) return null;
  try {
    return JSON.parse(decryptSecret(enc)) as Record<string, string>;
  } catch {
    return null;
  }
}

export function deleteMcpCredentialSecret(mcpId: string): void {
  const vault = loadSecretVault();
  if (!vault.mcpCredentials || !(mcpId in vault.mcpCredentials)) return;
  delete vault.mcpCredentials[mcpId];
  saveSecretVault(vault);
}

/** B7: Export raw vault JSON + master key material strictly inside encrypted archive (caller encrypts with owner password) */

export function setTelegramTokenSecret(token: string): void {
  const vault = loadSecretVault();
  vault.telegramBotToken = token.trim() ? encryptSecret(token.trim()) : undefined;
  saveSecretVault(vault);
}

export function getTelegramTokenSecret(): string {
  const envToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (envToken) return envToken;
  const vault = loadSecretVault();
  return vault.telegramBotToken ? decryptSecret(vault.telegramBotToken) : '';
}

export function setAgentTelegramTokenSecret(agentId: string, token: string): void {
  const vault = loadSecretVault();
  vault.agentTelegramTokens = vault.agentTelegramTokens ?? {};
  if (token.trim()) {
    vault.agentTelegramTokens[agentId] = encryptSecret(token.trim());
  } else {
    delete vault.agentTelegramTokens[agentId];
  }
  saveSecretVault(vault);
}

export function getAgentTelegramTokenSecret(agentId: string): string {
  const vault = loadSecretVault();
  const enc = vault.agentTelegramTokens?.[agentId];
  return enc ? decryptSecret(enc) : '';
}

export function setChannelConnectorSecret(connectorId: string, secret: string): void {
  const vault = loadSecretVault();
  vault.channelSecrets = vault.channelSecrets ?? {};
  if (secret.trim()) {
    vault.channelSecrets[connectorId] = encryptSecret(secret.trim());
  } else {
    delete vault.channelSecrets[connectorId];
  }
  saveSecretVault(vault);
}

export function getChannelConnectorSecret(connectorId: string): string {
  const vault = loadSecretVault();
  const enc = vault.channelSecrets?.[connectorId];
  return enc ? decryptSecret(enc) : '';
}

export function setChannelBotTokenSecret(connectorId: string, token: string): void {
  const vault = loadSecretVault();
  vault.channelBotTokens = vault.channelBotTokens ?? {};
  if (token.trim()) {
    vault.channelBotTokens[connectorId] = encryptSecret(token.trim());
  } else {
    delete vault.channelBotTokens[connectorId];
  }
  saveSecretVault(vault);
}

export function getChannelBotTokenSecret(connectorId: string): string {
  const vault = loadSecretVault();
  const enc = vault.channelBotTokens?.[connectorId];
  return enc ? decryptSecret(enc) : '';
}

export function setFederationPeerToken(peerId: string, token: string): void {
  const vault = loadSecretVault();
  vault.federationTokens = vault.federationTokens ?? {};
  if (token.trim()) {
    vault.federationTokens[peerId] = encryptSecret(token.trim());
  } else {
    delete vault.federationTokens[peerId];
  }
  saveSecretVault(vault);
}

export function getFederationPeerToken(peerId: string): string {
  const vault = loadSecretVault();
  const enc = vault.federationTokens?.[peerId];
  return enc ? decryptSecret(enc) : '';
}

export function setWebAuthPassword(plaintext: string): void {
  const vault = loadSecretVault();
  const normalized = normalizePasswordInput(plaintext);
  if (!normalized) {
    delete vault.webAuthPasswordHash;
    saveSecretVault(vault);
    return;
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(normalized, salt, 32).toString('hex');
  vault.webAuthPasswordHash = `${salt}:${derived}`;
  saveSecretVault(vault);
}

export function clearWebAuthPassword(): void {
  setWebAuthPassword('');
}

export function hasWebAuthPassword(): boolean {
  const vault = loadSecretVault();
  return Boolean(vault.webAuthPasswordHash);
}

export function verifyWebAuthPassword(plaintext: string): boolean {
  const vault = loadSecretVault();
  const stored = vault.webAuthPasswordHash;
  if (!stored) return false;
  const normalized = normalizePasswordInput(plaintext);
  if (!normalized) return false;
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const actualBuf = crypto.scryptSync(normalized, salt, 32);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function getWebSessionSecret(): string {
  const vault = loadSecretVault();
  if (vault.webSessionSecret) {
    const dec = decryptSecret(vault.webSessionSecret);
    if (dec) return dec;
  }
  const fresh = crypto.randomBytes(32).toString('hex');
  vault.webSessionSecret = encryptSecret(fresh);
  saveSecretVault(vault);
  return fresh;
}

export interface DeviceCredentialSecretPayload {
  username?: string;
  password?: string;
  apiToken?: string;
  sshPrivateKey?: string;
  extraNotes?: string;
}

export function setDeviceCredentialSecret(
  deviceId: string,
  creds: DeviceCredentialSecretPayload
): { stored: boolean; fields: string[] } {
  const vault = loadSecretVault();
  vault.deviceCredentials = vault.deviceCredentials ?? {};
  const cleaned: DeviceCredentialSecretPayload = {};
  if (creds.username?.trim()) cleaned.username = creds.username.trim();
  if (creds.password?.trim()) cleaned.password = creds.password.trim();
  if (creds.apiToken?.trim()) cleaned.apiToken = creds.apiToken.trim();
  if (creds.sshPrivateKey?.trim()) cleaned.sshPrivateKey = creds.sshPrivateKey.trim();
  if (creds.extraNotes?.trim()) cleaned.extraNotes = creds.extraNotes.trim();

  const fields = Object.keys(cleaned);
  if (fields.length === 0) {
    delete vault.deviceCredentials[deviceId];
    saveSecretVault(vault);
    return { stored: false, fields: [] };
  }
  vault.deviceCredentials[deviceId] = encryptSecret(JSON.stringify(cleaned));
  saveSecretVault(vault);
  return { stored: true, fields };
}

export function getDeviceCredentialSecret(deviceId: string): DeviceCredentialSecretPayload | null {
  const vault = loadSecretVault();
  const enc = vault.deviceCredentials?.[deviceId];
  if (!enc) return null;
  try {
    return JSON.parse(decryptSecret(enc)) as DeviceCredentialSecretPayload;
  } catch {
    return null;
  }
}

export function hasDeviceCredentialSecret(deviceId: string): boolean {
  const vault = loadSecretVault();
  return Boolean(vault.deviceCredentials?.[deviceId]);
}

export function deleteDeviceCredentialSecret(deviceId: string): void {
  const vault = loadSecretVault();
  if (!vault.deviceCredentials) return;
  delete vault.deviceCredentials[deviceId];
  saveSecretVault(vault);
}

export function setScopedApiTokenHash(tokenId: string, sha256Hex: string): void {
  const vault = loadSecretVault();
  vault.scopedApiTokenHashes = vault.scopedApiTokenHashes ?? {};
  vault.scopedApiTokenHashes[tokenId] = sha256Hex;
  saveSecretVault(vault);
}

export function getScopedApiTokenHash(tokenId: string): string {
  const vault = loadSecretVault();
  return vault.scopedApiTokenHashes?.[tokenId] || '';
}

export function listScopedApiTokenHashes(): Record<string, string> {
  const vault = loadSecretVault();
  return { ...(vault.scopedApiTokenHashes || {}) };
}

export function deleteScopedApiTokenHash(tokenId: string): void {
  const vault = loadSecretVault();
  if (!vault.scopedApiTokenHashes) return;
  delete vault.scopedApiTokenHashes[tokenId];
  saveSecretVault(vault);
}

let redactionCache: { key: string; values: string[] } | null = null;

export function listActiveVaultSecretValuesForRedaction(): string[] {
  // decryptSecret runs scrypt per entry; redaction is called on hot paths
  // (including emergency-stop notifications), so cache by vault file stamp.
  let cacheKey = '';
  try {
    const st = fs.statSync(getSecretsPath());
    cacheKey = `${getSecretsPath()}|${st.mtimeMs}|${st.size}`;
  } catch {
    cacheKey = `${getSecretsPath()}|missing`;
  }
  if (redactionCache && redactionCache.key === cacheKey) {
    return [...redactionCache.values];
  }
  const values: string[] = [];
  const vault = loadSecretVault();
  const addVal = (raw?: string) => {
    if (raw && raw.trim().length >= 4) {
      values.push(raw.trim());
    }
  };
  if (vault.telegramBotToken) addVal(decryptSecret(vault.telegramBotToken));
  for (const enc of Object.values(vault.providerKeys || {})) {
    addVal(decryptSecret(enc));
  }
  for (const enc of Object.values(vault.deviceCredentials || {})) {
    try {
      const parsed = JSON.parse(decryptSecret(enc)) as DeviceCredentialSecretPayload;
      addVal(parsed.password);
      addVal(parsed.apiToken);
      addVal(parsed.sshPrivateKey);
    } catch {
      // ignore corrupted entry
    }
  }
  redactionCache = { key: cacheKey, values: [...values] };
  return values;
}
