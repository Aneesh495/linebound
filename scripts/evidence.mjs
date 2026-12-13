import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash, randomUUID} from 'node:crypto';
import {mkdir, readFile, readdir, rename, stat, writeFile} from 'node:fs/promises';
import {arch, cpus, platform, release, totalmem} from 'node:os';
import {basename, join, resolve} from 'node:path';
import {replay, verifyCertificate} from '../src/oracle.mjs';
import {verifyArena, arena, arenaRollup, failurePaths} from './arena.mjs';
import {exactGate} from './exact-gate.mjs';
import {fixtures, PLAN} from './profiles.mjs';
import {drawGate} from './draw-gate.mjs';
import {chainGate} from './chain-gate.mjs';
import {treeGate} from './tree-gate.mjs';
import {stress} from './stress.mjs';
import {demo, tacticalGate} from './tactical-gate.mjs';

const files = ['meta.json', 'exact.json', 'stress.json', 'tactical.jsonl', 'chains.json', 'draws.json', 'tree.json', 'arena.jsonl', 'score.json',
  'controls.json', 'demo.json', 'browser/browser.json', 'browser/challenge.png',
  'browser/unresolved.png', 'browser/stress.png', 'browser/mobile.png'];

export function digest(data) { return createHash('sha256').update(data).digest('hex'); }
const safeSize = 40_000_000;

async function read(path) {
  const info = await stat(path);
  assert.ok(info.isFile() && info.size <= safeSize, 'Unsupported evidence file size');
  return readFile(path);
}

export async function json(path) { return JSON.parse((await read(path)).toString('utf8')); }
export async function write(path, data) { await writeFile(path, JSON.stringify(data, null, 2) + '\n'); }
export async function jsonl(path) { return (await read(path)).toString('utf8').trim().split('\n').map(line => JSON.parse(line)); }
export async function writeLines(path, data) { await writeFile(path, data.map(row => JSON.stringify(row)).join('\n') + '\n'); }

export async function source() {
  let value;
  try {
    value = (await readFile('SOURCE_COMMIT', 'utf8')).trim();
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    value = execFileSync('git', ['rev-parse', 'HEAD'], {encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']}).trim();
  }
  assert.match(value, /^[0-9a-f]{40}$/);
  return value;
}

export async function manifest(directory) {
  const hashes = Object.fromEntries(await Promise.all(files.map(async name => [name, digest(await read(join(directory, name)))])));
  await write(join(directory, 'manifest.json'), {version: 1, files: hashes});
}

function finite(value, name) {
  assert.ok(Number.isFinite(value) && value >= 0, 'Invalid ' + name);
}

export async function accept(out) {
  out = resolve(out);
  const stage = out + '.stage-' + randomUUID().slice(0, 8);
  await mkdir(stage, {recursive: true});
  const startedAt = new Date().toISOString();
  const start = performance.now();
  const timings = {};
  async function run(name, fn, raw) {
    const time = performance.now();
    const data = fn();
    const destination = join(stage, name + (raw ? '.jsonl' : '.json'));
    await (raw ? writeLines : write)(destination, data);
    timings[name] = performance.now() - time;
    console.log(name + ' complete in ' + timings[name].toFixed(1) + ' ms');
    return data;
  }
  try {
    await run('exact', exactGate);
    await run('stress', stress);
    await run('tactical', tacticalGate, true);
    await run('chains', chainGate);
    await run('draws', drawGate);
    await run('tree', treeGate);
    const games = await run('arena', arena, true);
    await run('score', () => arenaRollup(games));
    await run('controls', failurePaths);
    await run('demo', demo);
    const beforeBrowser = performance.now();
    execFileSync(process.execPath, ['scripts/browser.mjs', join(stage, 'browser')], {stdio: 'inherit', timeout: 45000});
    timings.browser = performance.now() - beforeBrowser;
    await write(join(stage, 'meta.json'), {
      version: 1, source: await source(), plan: PLAN, startedAt, run: basename(stage), command: 'make acceptance',
      environment: {node: process.version, platform: platform(), release: release(), arch: arch(),
        cpu: cpus()[0]?.model ?? 'unknown', logicalCores: cpus().length, hostMemory: totalmem(),
        githubRun: process.env.GITHUB_RUN_ID ?? null},
      wallMillis: performance.now() - start, peakRssBytes: process.resourceUsage().maxRSS * 1024, timings,
      attempted: {exact: 5478, tactical: PLAN.tactical.perCohort * PLAN.tactical.cohorts.length, arena: PLAN.arena.pairs * 2},
      completed: {exact: 5478, tactical: PLAN.tactical.perCohort * PLAN.tactical.cohorts.length, arena: games.length},
    });
    await manifest(stage);
    await rename(stage, out);
  } catch (error) {
    await write(join(stage, 'failure.json'), {startedAt, source: await source(), timings, error: error.message});
    throw new Error(error.message + '\nPartial output: ' + stage, {cause: error});
  }
  console.log('Evidence written to ' + out);
}

async function walk(directory, base = '') {
  const result = [];
  for (const entry of await readdir(join(directory, base), {withFileTypes: true})) {
    const path = base ? base + '/' + entry.name : entry.name;
    if (entry.isDirectory()) result.push(...await walk(directory, path));
    else if (entry.isFile()) result.push(path);
    else throw new Error('Invalid evidence entry ' + path);
  }
  return result;
}

export async function verify(out) {
  const directory = resolve(out);
  assert.deepEqual((await walk(directory)).sort(), [...files, 'manifest.json'].sort(), 'Missing or unexpected evidence entries');
  const index = await json(join(directory, 'manifest.json'));
  assert.equal(index.version, 1);
  assert.deepEqual(Object.keys(index.files).sort(), [...files].sort(), 'Incomplete manifest');
  for (const name of files) {
    assert.equal(digest(await read(join(directory, name))), index.files[name], 'Invalid digest for ' + name);
  }
  const meta = await json(join(directory, 'meta.json'));
  assert.equal(meta.version, 1);
  assert.equal(meta.source, await source(), 'Source input mismatch');
  assert.deepEqual(meta.plan, PLAN, 'Plan input mismatch');
  finite(meta.wallMillis, 'wall time');
  finite(meta.peakRssBytes, 'peak RSS');

  const rows = await jsonl(join(directory, 'tactical.jsonl'));
  const cases = fixtures();
  assert.equal(rows.length, cases.length, 'Tactical denominator mismatch');
  for (const [i, fixture] of cases.entries()) {
    const row = rows[i];
    assert.equal(row.id, fixture.id, 'Tactical input mismatch');
    assert.equal(row.status, fixture.expected, 'Tactical classification mismatch');
    assert.equal(row.inputSha, digest(JSON.stringify(fixture.position)), 'Tactical position input mismatch');
    finite(row.millis, 'tactical timing');
    if (row.proof) {
      assert.equal(row.proof.kind, fixture.expected);
      assert.deepEqual(verifyCertificate(fixture.position, row.proof, {explicit: true}), row.checked, 'Defense coverage mismatch');
      assert.equal(row.challenged, null);
    } else {
      assert.equal(row.checked, null);
      assert.equal(row.status, 'unknown', 'Missing tactical witness');
      assert.throws(() => verifyCertificate(fixture.position, fixture.claim), {message: row.challenged});
    }
  }

  const chains = await json(join(directory, 'chains.json'));
  assert.equal(chains.length, 12, 'Chain case count mismatch');
  for (const chain of chains) {
    assert.deepEqual(verifyCertificate(chain.position, chain.proof, {explicit: true}), chain.checked, 'Threat chain coverage mismatch');
  }
  assert.deepEqual(chains, chainGate(), 'Threat chain fixture mismatch');

  const draws = await json(join(directory, 'draws.json'));
  assert.equal(draws.length, 2, 'Draw case count mismatch');
  for (const {position, certificate, verification} of draws) {
    assert.deepEqual(verifyCertificate(position, certificate), verification);
  }
  assert.deepEqual(draws, drawGate(), 'Draw fixture mismatch');

  const tree = await json(join(directory, 'tree.json'));
  assert.deepEqual(verifyCertificate(tree.position, tree.result.certificate), tree.checked);
  assert.deepEqual(tree, treeGate(), 'Proof-number search replay mismatch');
  const games = await jsonl(join(directory, 'arena.jsonl'));
  verifyArena(games);
  assert.deepEqual(await json(join(directory, 'score.json')), arenaRollup(games), 'Arena rollup mismatch');
  assert.deepEqual(meta.attempted, {exact: 5478, tactical: rows.length, arena: games.length});
  assert.deepEqual(meta.completed, meta.attempted);
  assert.deepEqual(await json(join(directory, 'controls.json')), failurePaths(), 'Failure paths mismatch');
  assert.deepEqual(await json(join(directory, 'exact.json')), exactGate(), 'Exact comparison mismatch');
  const measuredStress = await json(join(directory, 'stress.json'));
  const verifiedStress = stress();
  for (const record of [measuredStress, verifiedStress]) {
    finite(record.regular.millis, 'stress time');
    finite(record.regular.rssBytes, 'stress RSS');
    delete record.regular.millis;
    delete record.regular.rssBytes;
  }
  assert.deepEqual(measuredStress, verifiedStress, 'Stress profile mismatch');

  const example = await json(join(directory, 'demo.json'));
  assert.deepEqual(example, demo(), 'Demo input or outcome mismatch');
  const desktop = await json(join(directory, 'browser/browser.json'));
  assert.match(desktop.browser, /Chrom/);
  assert.equal(desktop.checks.length, 8);
  assert.deepEqual(desktop.proofPacket, {version: 1, position: example.before,
    certificate: example.certificate, verification: example.checked}, 'Browser proof export mismatch');
  assert.deepEqual(verifyCertificate(desktop.proofPacket.position, desktop.proofPacket.certificate), desktop.proofPacket.verification);
  assert.equal(desktop.witness, 'Immediate win verified at 129, 128');
  assert.match(desktop.unresolved, /^Unresolved/);
  assert.deepEqual(desktop.canceled, {searching: 'Analyzing position…', final: 'Search canceled'});
  assert.equal(desktop.stressPosition.rules.rows * desktop.stressPosition.rules.cols, 1_000_000);
  assert.equal(desktop.stressPosition.moves.length, 1800);
  assert.equal(replay(desktop.stressPosition).winner, 0);
  assert.equal(desktop.frames.samples.length, 36);
  for (const sample of desktop.frames.samples) finite(sample, 'browser frame time');
  assert.equal(desktop.frames.p95, [...desktop.frames.samples].sort((a, b) => a - b)[34]);
  assert.ok(desktop.frames.p95 < 120);
  for (const file of files.filter(name => name.endsWith('.png'))) {
    assert.equal((await read(join(directory, file))).subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'Invalid browser capture');
  }
  console.log('Verified evidence for ' + meta.source + ': ' + rows.length + ' tactical positions, ' + games.length + ' arena games');
}
