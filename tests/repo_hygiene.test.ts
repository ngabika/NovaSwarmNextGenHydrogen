import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();

test('7: repository hygiene — single npm lockfile, valid package-lock.json, complete .gitignore, clean install/update scripts', () => {
  assert.equal(fs.existsSync(path.join(ROOT, 'bun.lock')), false, 'bun.lock must not exist');
  assert.equal(fs.existsSync(path.join(ROOT, 'bun.lockb')), false, 'bun.lockb must not exist');

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
    name: string;
    version: string;
  };
  const lockRaw = fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8');
  const lock = JSON.parse(lockRaw) as { name?: string; version?: string; lockfileVersion?: number };
  assert.equal(lock.name, pkg.name);
  assert.equal(lock.version, pkg.version);
  assert.ok((lock.lockfileVersion || 0) >= 2, 'package-lock.json must be lockfile v2+');

  const gitignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
  for (const required of [
    '.env',
    '.secrets*',
    '.state.json*',
    '.config.json',
    '.novaswarm-setup.log',
    '.login-locks.json',
    'audit-chain.jsonl*',
    'novaswarm.sqlite*',
    'backups/',
  ]) {
    assert.equal(gitignore.includes(required), true, `.gitignore missing pattern: ${required}`);
  }

  const installSh = fs.readFileSync(path.join(ROOT, 'install.sh'), 'utf8');
  const updateSh = fs.readFileSync(path.join(ROOT, 'update.sh'), 'utf8');
  const uninstallSh = fs.readFileSync(path.join(ROOT, 'uninstall.sh'), 'utf8');

  assert.equal(
    installSh.includes('initStateStore'),
    false,
    'install.sh must not reference missing initStateStore'
  );
  assert.equal(
    updateSh.includes('initStateStore'),
    false,
    'update.sh must not reference missing initStateStore'
  );
  assert.equal(installSh.includes('--no-password'), true, 'install.sh must support --no-password');
  assert.equal(
    installSh.includes('--generate-password'),
    true,
    'install.sh must support --generate-password'
  );
  assert.equal(
    installSh.includes('chattr +a'),
    true,
    'install.sh must attempt chattr +a on audit-chain.jsonl'
  );
  assert.equal(
    uninstallSh.includes('--service-only'),
    true,
    'uninstall.sh must support --service-only'
  );
});

test('8: package-lock.json includes linux-arm64-gnu and linux-x64-gnu native bindings and install.sh recovers from missing native binding', () => {
  const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8')) as {
    packages?: Record<string, { version?: string; resolved?: string; integrity?: string }>;
  };
  const pkgs = lock.packages || {};

  const requiredNativeBindings = [
    // ARM64 (Raspberry Pi / aarch64 glibc + musl)
    'node_modules/@rolldown/binding-linux-arm64-gnu',
    'node_modules/@rolldown/binding-linux-arm64-musl',
    'node_modules/@esbuild/linux-arm64',
    'node_modules/lightningcss-linux-arm64-gnu',
    'node_modules/lightningcss-linux-arm64-musl',
    'node_modules/@tailwindcss/oxide-linux-arm64-gnu',
    'node_modules/@tailwindcss/oxide-linux-arm64-musl',
    'node_modules/@rollup/rollup-linux-arm64-gnu',
    'node_modules/@rollup/rollup-linux-arm64-musl',
    // x64 (Linux glibc + musl)
    'node_modules/@rolldown/binding-linux-x64-gnu',
    'node_modules/@rolldown/binding-linux-x64-musl',
    'node_modules/@esbuild/linux-x64',
    'node_modules/lightningcss-linux-x64-gnu',
    'node_modules/lightningcss-linux-x64-musl',
    'node_modules/@tailwindcss/oxide-linux-x64-gnu',
    'node_modules/@tailwindcss/oxide-linux-x64-musl',
    'node_modules/@rollup/rollup-linux-x64-gnu',
    'node_modules/@rollup/rollup-linux-x64-musl',
    // macOS / Windows spot checks
    'node_modules/@rolldown/binding-darwin-arm64',
    'node_modules/@rolldown/binding-win32-x64-msvc',
    'node_modules/@esbuild/darwin-arm64',
    'node_modules/@esbuild/win32-x64',
  ];

  for (const pkgPath of requiredNativeBindings) {
    const entry = pkgs[pkgPath];
    assert.ok(entry, `package-lock.json missing native binding entry: ${pkgPath}`);
    assert.ok(
      typeof entry.resolved === 'string' && entry.resolved.startsWith('https://'),
      `package-lock.json missing resolved URL for: ${pkgPath}`
    );
    assert.ok(
      typeof entry.integrity === 'string' && entry.integrity.length > 0,
      `package-lock.json missing integrity hash for: ${pkgPath}`
    );
  }

  const installSh = fs.readFileSync(path.join(ROOT, 'install.sh'), 'utf8');
  assert.equal(
    installSh.includes('Cannot find native binding'),
    true,
    'install.sh must detect "Cannot find native binding" on build failure'
  );
  assert.equal(
    installSh.includes('rm -rf') && installSh.includes('npm install --no-audit --no-fund'),
    true,
    'install.sh must attempt single clean npm install fallback on native binding error'
  );
});
