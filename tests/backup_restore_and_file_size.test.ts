import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  createEncryptedBackupArchive,
  decryptBackupArchive,
  restoreEncryptedBackupArchive,
} from '../server/infra/externalBackup';
import { getState, updateState } from '../server/state/store';

test('backup: encrypted archive round-trips and restore brings state back', () => {
  const marker = `backup-marker-${Date.now()}`;
  updateState((s) => {
    s.settings.dailyCostLimitUsd = 42;
    (s as unknown as Record<string, unknown>).backupTestMarker = marker;
  });
  const archive = createEncryptedBackupArchive('teszt-jelszo-123');
  assert.ok(archive.sizeBytes > 100);
  assert.ok(!archive.envelopeJson.includes(marker), 'marker must not leak into ciphertext');

  const decoded = decryptBackupArchive(archive.buffer, 'teszt-jelszo-123');
  assert.equal((decoded.state as unknown as Record<string, unknown>).backupTestMarker, marker);
  assert.throws(() => decryptBackupArchive(archive.buffer, 'rossz-jelszo-123'));

  // Mutate, then restore from file and verify the marker state returns.
  updateState((s) => {
    s.settings.dailyCostLimitUsd = 7;
  });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'novaswarm-backup-'));
  const file = path.join(dir, 'backup.json');
  fs.writeFileSync(file, archive.buffer);
  const result = restoreEncryptedBackupArchive(file, 'teszt-jelszo-123');
  assert.ok(result.restoredAt);
  assert.equal(getState().settings.dailyCostLimitUsd, 42);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('architecture: no source file exceeds 1000 lines', () => {
  const roots = ['src', 'server', 'shared'];
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(entry.name)) {
        const lines = fs.readFileSync(p, 'utf8').split('\n').length;
        if (lines > 1000) offenders.push(`${p}: ${lines}`);
      }
    }
  };
  for (const r of roots) walk(r);
  assert.deepEqual(offenders, []);
});
