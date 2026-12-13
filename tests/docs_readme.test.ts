import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

function readText(filePath: string): string {
  return fs.readFileSync(filePath, 'utf8');
}

function headingLevels(markdown: string): number[] {
  return markdown
    .split('\n')
    .filter((line) => /^#{1,3}\s+/.test(line))
    .map((line) => line.match(/^(#{1,3})\s+/)![1].length);
}

function countTables(markdown: string): number {
  return markdown.split('\n').filter((line) => /^\|[\s:-]+\|/.test(line.trim())).length;
}

function countCodeBlocks(markdown: string): number {
  return (markdown.match(/^```/gm) || []).length / 2;
}

test('README.md and README.hu.md have matching structure and zero internal wave/F codes', () => {
  const en = readText('README.md');
  const hu = readText('README.hu.md');

  assert.deepEqual(headingLevels(en), headingLevels(hu));
  assert.equal(countTables(en), countTables(hu));
  assert.equal(countCodeBlocks(en), countCodeBlocks(hu));

  assert.equal(/\bF\d{3}\b/.test(en), false, 'README.md must not contain F### codes');
  assert.equal(/\bF\d{3}\b/.test(hu), false, 'README.hu.md must not contain F### codes');
  assert.equal(/\bBatch\s*\d+/i.test(en), false, 'README.md must not contain Batch labels');
  assert.equal(/\bBatch\s*\d+/i.test(hu), false, 'README.hu.md must not contain Batch labels');
});

test('All documented npm scripts and install.sh flags exist in the repository', () => {
  const en = readText('README.md');
  const hu = readText('README.hu.md');
  const pkg = JSON.parse(readText('package.json')) as { scripts: Record<string, string> };
  const installSh = readText('install.sh');

  for (const text of [en, hu]) {
    for (const match of text.matchAll(/npm run ([a-zA-Z0-9:_-]+)/g)) {
      const script = match[1];
      assert.ok(script in pkg.scripts, `Missing npm script documented in README: ${script}`);
    }
  }

  for (const flag of [
    '--non-interactive',
    '--no-password',
    '--password',
    '--generate-password',
    '--port',
    '--telegram-token',
    '--telegram-chat',
    '--with-remote-access',
    '--help',
  ]) {
    assert.ok(installSh.includes(flag), `Missing install.sh flag: ${flag}`);
  }
});

test('All documented docs/ files referenced in README exist on disk', () => {
  const en = readText('README.md');
  for (const match of en.matchAll(/\]\((docs\/[^)#]+\.md)\)/g)) {
    assert.ok(fs.existsSync(match[1]), `Missing linked doc file: ${match[1]}`);
  }
  for (const file of [
    'docs/remote-access.md',
    'docs/android.md',
    'docs/modules.md',
    'docs/cli.md',
    'docs/privacy-impact.md',
  ]) {
    assert.ok(fs.existsSync(file), `Missing required documentation file: ${file}`);
  }
});
