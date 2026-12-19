import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

test('update.sh: prev commit/backup survive re-exec, migration rollback, healthz version', () => {
  const sh = fs.readFileSync(path.join(process.cwd(), 'update.sh'), 'utf8');
  execFileSync('bash', ['-n', 'update.sh'], { cwd: process.cwd() });
  assert.match(sh, /NOVASWARM_UPDATE_PREV_COMMIT="\$\{PREV_COMMIT\}"/);
  assert.match(sh, /NOVASWARM_UPDATE_BACKUP_FILE="\$\{BACKUP_FILE\}"/);
  assert.match(sh, /adatmigráció sikertelen.*rollback_to_prev/s);
  assert.match(sh, /EXPECTED_VERSION/);
  assert.match(sh, /wait_for_healthz "\$\{ROLLED_BACK_VERSION\}"/);
});
