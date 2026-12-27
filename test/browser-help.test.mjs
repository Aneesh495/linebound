import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';

test('browser check --help prints usage and does not start a browser run', () => {
  const result = spawnSync(process.execPath, ['scripts/browser.mjs', '--help'], {encoding: 'utf8', timeout: 5000});
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Usage: node scripts\/browser\.mjs/);
  assert.equal(existsSync('--help'), false);
});
