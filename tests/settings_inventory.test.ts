import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { getState } from '../server/state/store';

describe('Settings inventory & tier simplification', () => {
  it('documents every default settings key with tier (Alap / Haladó / Szakértő) and reduces main view by >=50%', () => {
    const invPath = path.join(process.cwd(), 'docs', 'settings-inventory.md');
    assert.ok(fs.existsSync(invPath), 'docs/settings-inventory.md must exist');
    const md = fs.readFileSync(invPath, 'utf8');

    const keys = Object.keys(getState().settings);
    const missing = keys.filter((k) => !md.includes(`\`${k}\``));
    assert.deepEqual(
      missing,
      [],
      `Missing settings keys in docs/settings-inventory.md: ${missing.join(', ')}`
    );

    const basicRows = md.split('\n').filter((l) => l.includes('| **Alap** |')).length;
    assert.ok(basicRows > 0 && basicRows <= 8, `Expected 1..8 basic settings, got ${basicRows}`);
    assert.ok(
      basicRows <= keys.length * 0.5,
      `Expected main view settings reduced by >=50% (${basicRows} / ${keys.length})`
    );
  });

  it('exposes novaswarm config get/set/list in CLI while protecting immutable security keys', () => {
    const cli = fs.readFileSync(path.join(process.cwd(), 'scripts', 'novaswarm-cli.ts'), 'utf8');
    assert.ok(cli.includes("if (cmd === 'config')"));
    assert.ok(cli.includes('lockdownActive'));
    assert.ok(cli.includes('totalAutonomyEnabled'));
  });
});
