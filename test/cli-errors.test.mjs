import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const cli = fileURLToPath(new URL('../scripts/linebound.mjs', import.meta.url));
const run = (args, env = {}) => spawnSync(process.execPath, [cli, ...args], {
  encoding: 'utf8', env: {...process.env, LINEBOUND_DEBUG: '', ...env},
});
const oneLineError = result => {
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /^Error: /);
  assert.doesNotMatch(result.stderr, /\n\s+at /);
};

test('command-line input errors print one line without a stack trace', () => {
  const d = mkdtempSync(join(tmpdir(), 'linebound-cli-errors-'));
  try {
    const bad = join(d, 'bad.json');
    writeFileSync(bad, 'nope\n');
    const empty = join(d, 'empty.json');
    writeFileSync(empty, '{}');
    oneLineError(run(['analyze', join(d, 'missing.json')]));
    oneLineError(run(['analyze', bad]));
    oneLineError(run(['analyze', empty]));
    oneLineError(run(['analyze', d]));
    oneLineError(run(['verify-proof', join(d, 'missing.json')]));
    oneLineError(run(['analyze']));
    oneLineError(run(['not-a-command']));
  } finally {
    rmSync(d, {recursive: true, force: true});
  }
});

test('LINEBOUND_DEBUG keeps the stack trace for unexpected failures', () => {
  const result = run(['analyze', '/nonexistent-linebound.json'], {LINEBOUND_DEBUG: '1'});
  assert.equal(result.status, 1);
  assert.match(result.stderr, /\n\s+at /);
});

test('--help prints usage and succeeds', () => {
  for (const flag of ['--help', '-h', 'help']) {
    const result = run([flag]);
    assert.equal(result.status, 0, flag);
    assert.match(result.stdout, /^Usage: node scripts\/linebound\.mjs COMMAND/);
    assert.equal(result.stderr, '');
  }
});

test('commands reject surplus arguments rather than silently using another input', () => {
  for (const args of [['exact', 'unexpected'], ['verify-proof', 'position.json', 'proof.json', 'extra']]) {
    const result = run(args);
    oneLineError(result);
    assert.match(result.stderr, /Too many arguments/);
  }
});
