import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';

test('negative controls --help prints usage and exits 0', () => {
  const result = spawnSync(process.execPath, ['scripts/negative.mjs', '--help'], {encoding: 'utf8'});
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Usage: node scripts\/negative\.mjs/);
  assert.equal(result.stderr, '');
});

test('negative controls rejects an unknown option', () => {
  const result = spawnSync(process.execPath, ['scripts/negative.mjs', '--bogus'], {encoding: 'utf8'});
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Usage: node scripts\/negative\.mjs/);
});
