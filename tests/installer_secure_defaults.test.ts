import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const installSh = readFileSync(new URL('../install.sh', import.meta.url), 'utf8');

test('installer secure defaults: generated password by default, passwordless only explicit opt-in', () => {
  assert.match(
    installSh,
    /Secure default: non-interactive run without explicit password generates one/
  );
  assert.match(installSh, /--no-password/);
  assert.doesNotMatch(installSh, /stays passwordless cleanly/);
  assert.doesNotMatch(installSh, /Enter = nincs jelszó/);
});

test('installer secure defaults: NOPASSWD sudo only with explicit opt-in flag', () => {
  assert.match(installSh, /--with-nopasswd-sudo/);
  assert.match(installSh, /WITH_NOPASSWD_SUDO.*-eq 1.*RUN_USER/);
  assert.match(installSh, /NOPASSWD sudo nem kerül telepítésre \(biztonságos alapérték\)/);
});
