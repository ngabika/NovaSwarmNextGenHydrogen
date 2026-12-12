import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type { ExternalBackupRecord, NovaSwarmState } from '../../shared/types';
import { validateSafeOutboundUrl } from '../security/egressAndCrypto';
import { assertHostPermission } from '../security/permissionGate';
import { notifyExceptionToTelegram } from '../security/totalAutonomy';
import {
  appendAuditLog,
  exportVaultBundleForEncryptedBackup,
  getNamedSecret,
  getState,
  restoreVaultBundleFromEncryptedBackup,
  saveState,
  setNamedSecret,
  updateState,
} from '../state/store';

const execFileAsync = promisify(execFile);

const BACKUP_FORMAT_MAGIC = 'NOVASWARM-ENC-BACKUP-V1';

export interface EncryptedBackupEnvelope {
  magic: string;
  kdf: 'scrypt';
  cipher: 'aes-256-gcm';
  saltHex: string;
  ivHex: string;
  authTagHex: string;
  ciphertextBase64: string;
  plaintextSha256: string;
  createdAt: string;
}

export function saveExternalBackupPassword(password: string): void {
  const clean = password.trim();
  if (!clean) throw new Error('Titkosítási jelszó megadása kötelező.');
  setNamedSecret('external_backup_password', clean);
  updateState((s) => {
    s.settings.hasExternalBackupPassword = true;
  });
}

export function resolveExternalBackupPassword(explicitPassword?: string): string {
  const pw =
    explicitPassword?.trim() ||
    getNamedSecret('external_backup_password') ||
    process.env.NOVASWARM_BACKUP_PASSWORD?.trim();
  if (!pw) {
    throw new Error(
      'Külső mentéshez nincs megadva titkosítási jelszó (Beállítások -> Külső mentés jelszava vagy NOVASWARM_BACKUP_PASSWORD).'
    );
  }
  return pw;
}

export function createEncryptedBackupArchive(password: string): {
  envelopeJson: string;
  buffer: Buffer;
  sha256: string;
  sizeBytes: number;
} {
  if (!password || password.length < 6) {
    throw new Error('A biztonsági mentés jelszava legalább 6 karakter hosszú legyen.');
  }
  const stateSnapshot = getState();
  const vaultBundle = exportVaultBundleForEncryptedBackup();
  const payload = JSON.stringify({
    version: 1,
    createdAt: new Date().toISOString(),
    state: stateSnapshot,
    vaultBundle,
  });

  const plaintextBuf = Buffer.from(payload, 'utf8');
  const plaintextSha256 = crypto.createHash('sha256').update(plaintextBuf).digest('hex');
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(password, salt, 32);
  const iv = crypto.randomBytes(12);

  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintextBuf), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const envelope: EncryptedBackupEnvelope = {
    magic: BACKUP_FORMAT_MAGIC,
    kdf: 'scrypt',
    cipher: 'aes-256-gcm',
    saltHex: salt.toString('hex'),
    ivHex: iv.toString('hex'),
    authTagHex: authTag.toString('hex'),
    ciphertextBase64: ciphertext.toString('base64'),
    plaintextSha256,
    createdAt: new Date().toISOString(),
  };

  const envelopeJson = JSON.stringify(envelope, null, 2);
  const buffer = Buffer.from(envelopeJson, 'utf8');
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  return { envelopeJson, buffer, sha256, sizeBytes: buffer.length };
}

export function decryptBackupArchive(
  rawInput: Buffer | string,
  password: string
): {
  version: number;
  createdAt: string;
  state: NovaSwarmState;
  vaultBundle: Record<string, unknown>;
} {
  const rawStr = Buffer.isBuffer(rawInput) ? rawInput.toString('utf8') : rawInput;
  let env: EncryptedBackupEnvelope;
  try {
    env = JSON.parse(rawStr) as EncryptedBackupEnvelope;
  } catch {
    throw new Error('Érvénytelen mentésfájl: nem JSON formátumú.');
  }

  if (env.magic !== BACKUP_FORMAT_MAGIC || env.cipher !== 'aes-256-gcm') {
    throw new Error('Ismeretlen vagy nem támogatott NovaSwarm mentési formátum.');
  }

  try {
    const salt = Buffer.from(env.saltHex, 'hex');
    const iv = Buffer.from(env.ivHex, 'hex');
    const authTag = Buffer.from(env.authTagHex, 'hex');
    const ciphertext = Buffer.from(env.ciphertextBase64, 'base64');
    const key = crypto.scryptSync(password, salt, 32);

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);

    const actualSha = crypto.createHash('sha256').update(plaintext).digest('hex');
    if (env.plaintextSha256 && actualSha !== env.plaintextSha256) {
      throw new Error('SHA-256 ellenőrzőösszeg eltérés (sérült vagy manipulált mentés).');
    }

    const parsed = JSON.parse(plaintext.toString('utf8')) as {
      version: number;
      createdAt: string;
      state: NovaSwarmState;
      vaultBundle: Record<string, unknown>;
    };
    if (!parsed.state || !parsed.vaultBundle) {
      throw new Error('Hiányzó állapot- vagy széf-adat a visszafejtett mentésben.');
    }
    return parsed;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/unable to authenticate|unsupported state/i.test(msg)) {
      throw new Error(
        'Hibás jelszó vagy sérült titkosított mentésfájl (GCM hitelesítés sikertelen).'
      );
    }
    throw new Error(`Mentés visszafejtése sikertelen: ${msg}`);
  }
}

function validateDecodedBackupState(rawState: unknown): asserts rawState is NovaSwarmState {
  if (!rawState || typeof rawState !== 'object' || Array.isArray(rawState)) {
    throw new Error('Sérült mentés: érvénytelen state objektum.');
  }
  const st = rawState as Partial<NovaSwarmState>;
  if (!st.settings || typeof st.settings !== 'object' || Array.isArray(st.settings)) {
    throw new Error('Sérült mentés: hiányzó vagy érvénytelen settings.');
  }
  if (
    !Array.isArray(st.agents) ||
    !Array.isArray(st.kanban) ||
    !Array.isArray(st.memories) ||
    !Array.isArray(st.mcpServers)
  ) {
    throw new Error(
      'Sérült mentés: hiányzó kötelező gyűjtemények (agents/kanban/memories/mcpServers).'
    );
  }
}

export function validateSafeRsyncDestination(destination: string): string {
  const clean = String(destination || '').trim();
  if (!clean) {
    throw new Error('Hiányzó ssh_rsync célállomás.');
  }
  if (clean.startsWith('-')) {
    throw new Error(`Tiltott ssh_rsync célállomás (opció-injekció tilos): ${clean}`);
  }
  if (/[;&|`$<>()\r\n\0]/.test(clean) || /\s/.test(clean)) {
    throw new Error(`Tiltott karakterek az ssh_rsync célállomásban: ${clean}`);
  }
  return clean;
}

export function restoreEncryptedBackupArchive(
  filePath: string,
  password: string
): {
  restoredAt: string;
  agentCount: number;
  memoryCount: number;
} {
  const abs = path.resolve(filePath);
  if (!fs.existsSync(abs)) {
    throw new Error(`Mentésfájl nem található: ${abs}`);
  }
  const buf = fs.readFileSync(abs);
  const decoded = decryptBackupArchive(buf, password);
  validateDecodedBackupState(decoded.state);

  const prevStateSnapshot = structuredClone(getState());
  const prevVaultSnapshot = exportVaultBundleForEncryptedBackup();

  try {
    restoreVaultBundleFromEncryptedBackup(decoded.vaultBundle);
    saveState(decoded.state);
  } catch (err) {
    try {
      restoreVaultBundleFromEncryptedBackup(prevVaultSnapshot);
    } catch {
      // best-effort vault rollback
    }
    try {
      saveState(prevStateSnapshot);
    } catch {
      // best-effort state rollback
    }
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Visszaállítás sikertelen — előző állapot visszaállítva: ${msg}`);
  }

  appendAuditLog({
    type: 'security',
    sourceAgentId: 'external-backup',
    sourceAgentName: 'Külső Titkosított Mentés',
    message: `Teljes állapot és titoktár visszaállítva fájlból (${path.basename(abs)})`,
    verifiedExecution: true,
  });

  return {
    restoredAt: new Date().toISOString(),
    agentCount: decoded.state.agents?.length ?? 0,
    memoryCount: decoded.state.memories?.length ?? 0,
  };
}

export type BackupExecFn = (
  bin: string,
  args: string[]
) => Promise<{ stdout: string; stderr: string }>;

export async function runExternalEncryptedBackup(opts?: {
  password?: string;
  targetType?: ExternalBackupRecord['targetType'];
  destination?: string;
  execFn?: BackupExecFn;
  fetchFn?: typeof fetch;
  telegramSender?: (text: string) => Promise<unknown>;
  stagingDir?: string;
}): Promise<ExternalBackupRecord> {
  const state = getState();
  const configuredType =
    state.settings.externalBackupType && state.settings.externalBackupType !== 'none'
      ? state.settings.externalBackupType
      : 'usb_mount';
  const targetType = opts?.targetType || configuredType;
  const nowIso = new Date().toISOString();
  const stamp = nowIso.replace(/[:.]/g, '-').slice(0, 19);
  const fileName = `novaswarm-backup-${stamp}.nsbak.json`;

  let destination = opts?.destination?.trim() || '';
  if (!destination) {
    if (targetType === 'usb_mount')
      destination =
        state.settings.externalBackupTarget?.trim() || path.join(process.cwd(), 'backups');
    else if (targetType === 'ssh_rsync')
      destination = state.settings.externalBackupTarget?.trim() || '';
    else
      destination =
        state.settings.externalBackupS3Endpoint?.trim() ||
        state.settings.externalBackupTarget?.trim() ||
        '';
  }

  const record: ExternalBackupRecord = {
    id: `extbak-${crypto.randomUUID().slice(0, 8)}`,
    createdAt: nowIso,
    targetType,
    destination: destination || '(nincs megadva)',
    fileName,
    sizeBytes: 0,
    sha256: '',
    ok: false,
  };

  try {
    const pw = resolveExternalBackupPassword(opts?.password);
    if (!destination) {
      throw new Error(`Hiányzó célútvonal/célállomás a(z) ${targetType} mentéshez.`);
    }

    const archive = createEncryptedBackupArchive(pw);
    record.sizeBytes = archive.sizeBytes;
    record.sha256 = archive.sha256;

    if (targetType === 'usb_mount') {
      const targetDir = path.resolve(destination);
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }
      const outFile = path.join(targetDir, fileName);
      const tmpFile = `${outFile}.tmp`;
      fs.writeFileSync(tmpFile, archive.buffer);
      fs.renameSync(tmpFile, outFile);
      record.destination = outFile;
    } else if (targetType === 'ssh_rsync') {
      const safeDest = validateSafeRsyncDestination(destination);
      assertHostPermission(`backup:rsync:${safeDest}`);
      const stageBase = opts?.stagingDir || path.join(process.cwd(), 'backups');
      if (!fs.existsSync(stageBase)) fs.mkdirSync(stageBase, { recursive: true });
      const localStage = path.join(stageBase, fileName);
      fs.writeFileSync(localStage, archive.buffer);
      try {
        const execFn: BackupExecFn =
          opts?.execFn || ((bin, args) => execFileAsync(bin, args, { timeout: 30_000 }));
        const remoteDest = safeDest.endsWith('/')
          ? `${safeDest}${fileName}`
          : `${safeDest}/${fileName}`;
        await execFn('rsync', ['-az', '--protect-args', '--', localStage, remoteDest]);
        record.destination = remoteDest;
      } finally {
        if (fs.existsSync(localStage)) fs.rmSync(localStage, { force: true });
      }
    } else {
      const urlCheck = validateSafeOutboundUrl(destination);
      if (!urlCheck.ok) {
        throw new Error(urlCheck.reason || 'Tiltott S3 célpont URL.');
      }
      const base = destination.replace(/\/+$/, '');
      const uploadUrl = base.endsWith('.json') ? base : `${base}/${fileName}`;
      const fetchFn = opts?.fetchFn || fetch;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'x-amz-content-sha256': archive.sha256,
      };
      const bearer = getNamedSecret('external_backup_s3_token');
      if (bearer) headers['Authorization'] = `Bearer ${bearer}`;
      const res = await fetchFn(uploadUrl, {
        method: 'PUT',
        headers,
        body: new Uint8Array(archive.buffer),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        throw new Error(`S3/HTTP feltöltési hiba: HTTP ${res.status}`);
      }
      record.destination = uploadUrl;
    }

    record.ok = true;
    updateState((s) => {
      s.externalBackups = [record, ...(s.externalBackups || [])].slice(0, 40);
      s.settings.lastExternalBackupAt = nowIso;
      s.settings.lastExternalBackupStatus = `OK (${targetType}, ${record.sizeBytes} B)`;
    });

    appendAuditLog({
      type: 'system',
      sourceAgentId: 'external-backup',
      sourceAgentName: 'Külső Titkosított Mentés',
      message: `Titkosított külső mentés sikeres (${targetType} -> ${record.destination}, SHA-256: ${record.sha256.slice(0, 12)}…)`,
      verifiedExecution: true,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    record.ok = false;
    record.error = msg;

    updateState((s) => {
      s.externalBackups = [record, ...(s.externalBackups || [])].slice(0, 40);
      s.settings.lastExternalBackupStatus = `HIBA: ${msg.slice(0, 140)}`;
    });

    appendAuditLog({
      type: 'system',
      sourceAgentId: 'external-backup',
      sourceAgentName: 'Külső Titkosított Mentés',
      message: `Külső titkosított mentés SIKERTELEN (${targetType}): ${msg}`,
      verifiedExecution: false,
    });

    const alertMsg = `🚨 [Külső Titkosított Mentés Hiba]\nCél: ${targetType} (${destination || '-'})\nOk: ${msg}`;
    if (opts?.telegramSender) {
      await opts.telegramSender(alertMsg).catch(() => {});
    } else {
      await notifyExceptionToTelegram(alertMsg, true).catch(() => {});
    }
  }

  return record;
}
