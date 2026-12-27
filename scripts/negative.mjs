import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {cp, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {dirname, join, resolve} from 'node:path';
import {json, jsonl, manifest, write, writeLines} from './evidence.mjs';

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log('Usage: node scripts/negative.mjs [EVIDENCE_DIR] [OUTPUT_JSON]');
  console.log('Copy an evidence bundle, apply negative controls, and require verification to reject each one.');
  process.exit(0);
}
if (args.some(arg => arg.startsWith('-'))) {
  console.error('Usage: node scripts/negative.mjs [EVIDENCE_DIR] [OUTPUT_JSON]');
  process.exit(2);
}

const evidence = resolve(process.argv[2] ?? 'evidence/full');
const destination = resolve(process.argv[3] ?? 'build/negative.json');
const scratch = await mkdtemp(join(dirname(evidence), '.negative-'));

const tests = [
  {name: 'false win', file: 'tactical.jsonl', reason: 'Claimed placement does not win', mutate: rows => {
    const action = rows[0].proof;
    action.move += 1000;
  }},
  {name: 'false defense total', file: 'tactical.jsonl', reason: 'Defense coverage mismatch', mutate: rows => {
    rows.find(row => row.status === 'fork').checked.covered++;
  }},
  {name: 'forcing reply replaced', file: 'chains.json', reason: 'Invalid forcing hole', mutate: chains => {
    chains[0].proof.hole = chains[0].proof.move;
  }},
  {name: 'false draw with a reachable line', file: 'draws.json', reason: 'Draw still has a viable segment', mutate: draws => {
    draws[0].position.rules.k--;
  }},
  {name: 'unresolved promoted to proof', file: 'tactical.jsonl', reason: 'Tactical classification mismatch', mutate: rows => {
    rows.find(row => row.status === 'unknown').status = 'fork';
  }},
  {name: 'legal history replaced with duplicate move', file: 'arena.jsonl', reason: 'Illegal replay move', mutate: games => {
    const game = games.find(row => row.pair % 97 !== 0 && row.trace.length > 3 && row.trace.every(step => !step.proof));
    game.trace[2].id = game.trace[1].id;
  }},
  {name: 'arena loss omitted in rollup', file: 'score.json', reason: 'Arena rollup mismatch', mutate: score => {
    score.totals.loss--;
    score.totals.unknown++;
  }},
  {name: 'rules input digest changed', file: 'tactical.jsonl', reason: 'Tactical position input mismatch', mutate: rows => {
    rows[0].inputSha = '0'.repeat(64);
  }},
  {name: 'corruption', file: 'demo.json', reason: 'Invalid digest', mode: 'corrupt'},
  {name: 'missing file', file: 'exact.json', reason: 'Missing or unexpected evidence entries', mode: 'omit'},
];

const results = [];
try {
  for (const test of tests) {
    const copy = join(scratch, 'case');
    await cp(evidence, copy, {recursive: true});
    const path = join(copy, test.file);
    if (test.mode === 'omit') await rm(path);
    else if (test.mode === 'corrupt') await writeFile(path, '{}\n');
    else {
      const multiline = test.file.endsWith('.jsonl');
      const record = await (multiline ? jsonl : json)(path);
      test.mutate(record);
      await (multiline ? writeLines : write)(path, record);
      await manifest(copy);
    }
    const start = performance.now();
    const check = spawnSync(process.execPath, ['scripts/linebound.mjs', 'verify', copy], {encoding: 'utf8', timeout: 120000});
    assert.equal(check.status, 1, test.name + ' unexpectedly passed or timed out');
    assert.ok(check.stderr.includes(test.reason), test.name + ': ' + check.stderr);
    results.push({name: test.name, reason: test.reason, exit: check.status, stdout: check.stdout,
      stderr: check.stderr, millis: performance.now() - start});
    await rm(copy, {recursive: true, force: true});
  }
  await write(destination, results);
  console.log(results.length + ' negative controls rejected');
} finally {
  await rm(scratch, {recursive: true, force: true});
}
