import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {demo} from '../scripts/tactical-gate.mjs';

const cli = fileURLToPath(new URL('../scripts/linebound.mjs', import.meta.url));

test('verify-proof rechecks the saved demo receipt, including falsy values', () => {
  const d = mkdtempSync(join(tmpdir(), 'linebound-proof-cli-'));
  try {
    const fixture = demo();
    const p = join(d, 'proof.json');
    const save = data => writeFileSync(p, JSON.stringify(data));
    save(fixture);
    const valid = execFileSync(process.execPath, [cli, 'verify-proof', p], {encoding: 'utf8'});
    assert.deepEqual(JSON.parse(valid), fixture.checked);
    for (const checked of [{...fixture.checked, covered: fixture.checked.covered + 1}, null]) {
      save({...fixture, checked});
      const failed = spawnSync(process.execPath, [cli, 'verify-proof', p], {encoding: 'utf8'});
      assert.equal(failed.status, 1, 'a changed demo verification receipt must be rejected');
      assert.match(failed.stderr, /Proof packet verification mismatch/);
      assert.equal(failed.stdout, '');
    }
  } finally {
    rmSync(d, {recursive: true, force: true});
  }
});
