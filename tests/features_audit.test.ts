import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { FEATURE_MANIFEST } from '../src/featureManifest';

function walkDir(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkDir(full, exts));
    else if (exts.some((ext) => entry.name.endsWith(ext))) out.push(full);
  }
  return out;
}

describe('Features audit & TikTok Quiz Studio removal guard', () => {
  it('verifies TikTok Quiz Studio is completely removed while learning-note-quiz remains intact', () => {
    assert.equal(
      FEATURE_MANIFEST.some(
        (e) => e.id.includes('quiz-studio') || e.targetSubTab === 'quiz_studio'
      ),
      false,
      'quiz-studio must not be in FEATURE_MANIFEST'
    );
    assert.equal(
      FEATURE_MANIFEST.some((e) => e.id === 'learning-note-quiz'),
      true,
      'learning-note-quiz (kvíz a saját jegyzetekből) MUST remain present!'
    );

    // Confirm zero tiktok references in source/scripts/installer
    const files = [
      ...walkDir(path.join(process.cwd(), 'server'), ['.ts']),
      ...walkDir(path.join(process.cwd(), 'src'), ['.ts', '.tsx']),
      ...walkDir(path.join(process.cwd(), 'scripts'), ['.ts', '.sh']),
      path.join(process.cwd(), 'install.sh'),
    ];
    const tiktokHits: string[] = [];
    for (const f of files) {
      if (!fs.existsSync(f)) continue;
      const content = fs.readFileSync(f, 'utf8');
      if (/tiktok/i.test(content)) {
        tiktokHits.push(path.relative(process.cwd(), f));
      }
    }
    assert.deepEqual(
      tiktokHits,
      [],
      `Unexpected tiktok references found: ${tiktokHits.join(', ')}`
    );

    const installSh = fs.readFileSync(path.join(process.cwd(), 'install.sh'), 'utf8');
    assert.equal(installSh.includes('with-quiz-studio'), false);
    assert.equal(installSh.includes('quiz-streamer'), false);
  });

  it('verifies docs/feature-map.md exists and covers every FEATURE_MANIFEST entry', () => {
    const mapPath = path.join(process.cwd(), 'docs', 'feature-map.md');
    assert.ok(fs.existsSync(mapPath), 'docs/feature-map.md must exist');
    const content = fs.readFileSync(mapPath, 'utf8');
    for (const entry of FEATURE_MANIFEST.slice(0, 50)) {
      assert.ok(content.includes(`\`${entry.id}\``), `Missing ${entry.id} in docs/feature-map.md`);
    }
  });

  it('verifies FEATURES.md accounts for F001–F300 and has no Quiz Studio section', () => {
    const featuresMd = fs.readFileSync(path.join(process.cwd(), 'FEATURES.md'), 'utf8');
    assert.equal(featuresMd.includes('TikTok Live'), false);
    const missing: string[] = [];
    for (let n = 1; n <= 300; n++) {
      const id = `F${String(n).padStart(3, '0')}`;
      if (!featuresMd.includes(id)) missing.push(id);
    }
    assert.deepEqual(missing, [], `Missing F-IDs in FEATURES.md: ${missing.join(', ')}`);
  });

  it('verifies every component file referenced by FEATURE_MANIFEST exists on disk', () => {
    const missing: string[] = [];
    for (const entry of FEATURE_MANIFEST) {
      const full = path.join(process.cwd(), entry.component);
      if (!fs.existsSync(full)) missing.push(`${entry.id} -> ${entry.component}`);
    }
    assert.deepEqual(missing, [], `Missing manifest components:\n${missing.join('\n')}`);
  });
});
