import assert from 'node:assert/strict';
import {search} from '../src/search.mjs';
import {mkdir} from 'node:fs/promises';
import {dirname} from 'node:path';
import {Board} from '../src/board.mjs';
import {branchOverlap} from '../src/branch-overlap.mjs';
import {exact} from '../src/exact.mjs';
import {describeSymmetry, describeActionOrbits} from '../src/symmetry.mjs';
import {proofTree} from '../src/proof-tree.mjs';
import {treeGate} from './tree-gate.mjs';
import {verifyCertificate} from '../src/oracle.mjs';
import {arena, arenaRollup} from './arena.mjs';
import {accept, json, verify, write} from './evidence.mjs';
import {exactGate} from './exact-gate.mjs';
import {stress} from './stress.mjs';
import {demo, tacticalGate} from './tactical-gate.mjs';

const [command, path, proofPath, ...extra] = process.argv.slice(2);
if (command === '--help' || command === '-h' || command === 'help') {
  console.log([
    'Usage: node scripts/linebound.mjs COMMAND [PATH] [PROOF]',
    '',
    '  move-support PATH            Enumerate exact root move outcomes on bounded positions',
    '  branch-overlap PATH [DEPTH]  Exact bounded root-action reachability overlap',
    '  symmetry PATH                Report exact rule-preserving position orbit and stabilizer',
    '  action-orbits PATH           Partition legal actions under the current colored stabilizer',
    '  analyze PATH                 Analyze a position and include a verified certificate when one is found',
    '  tree-proof [PATH]            Search a position with at most 14 empty cells, or run the tree gate',
    '  verify-proof [PATH] [PROOF]  Recheck a saved proof packet, a position with a certificate, or the demo',
    '  demo [PATH]                  Write the challenge demo receipt',
    '  exact | stress | arena | prove',
    '  acceptance [DIR] | verify [DIR]',
  ].join('\n'));
  process.exit(0);
}
const show = value => console.log(JSON.stringify(value, null, 2));
try {
  const arity = {'branch-overlap': 2, analyze: 1, symmetry: 1, 'action-orbits': 1, 'move-support': 1, 'tree-proof': 1, exact: 0, stress: 0, arena: 0,
    prove: 0, demo: 1, 'verify-proof': 2, acceptance: 1, verify: 1};
  const count = extra.length + Number(path !== undefined) + Number(proofPath !== undefined);
  if (Object.hasOwn(arity, command) && count > arity[command]) {
    throw new Error('Too many arguments for ' + command + '; see --help');
  }
  switch (command) {
    case 'move-support': {
      if (!path) throw new Error('Provide POSITION=/path/to/position.json');
      show(exact(Board.load(await json(path)), {allMoves: true}));
      break;
    }
    case 'branch-overlap': {
      if (!path) throw new Error('Provide POSITION=/path/to/position.json');
      if (proofPath !== undefined && !/^[1-5]$/.test(proofPath)) throw new Error('Depth must be 1..5');
      show(branchOverlap(Board.load(await json(path)), proofPath === undefined ? 3 : Number(proofPath)));
      break;
    }
    case 'symmetry': {
      if (!path) throw new Error('Provide POSITION=/path/to/position.json');
      show(describeSymmetry(Board.load(await json(path))));
      break;
    }
    case 'action-orbits': {
      if (!path) throw new Error('Provide POSITION=/path/to/position.json');
      show(describeActionOrbits(Board.load(await json(path))));
      break;
    }
    case 'analyze': {
      if (!path) throw new Error('Provide POSITION=/path/to/position.json');
      const position = await json(path);
      const result = search(Board.load(position), {chains: 2, nodes: 30000});
      const verification = result.certificate ? verifyCertificate(position, result.certificate, {explicit: true}) : null;
      show({version: 1, position, ...result, verification});
      break;
    }
    case 'tree-proof': {
      if (!path) show(treeGate());
      else {
        const position = await json(path);
        const result = proofTree(Board.load(position));
        show({...result, checked: result.certificate ? verifyCertificate(position, result.certificate) : null});
      }
      break;
    }
    case 'exact': show(exactGate()); break;
    case 'stress': show(stress()); break;
    case 'arena': show(arenaRollup(arena())); break;
    case 'prove': {
      const cases = tacticalGate();
      const totals = {};
      for (const row of cases) totals[row.status] = (totals[row.status] ?? 0) + 1;
      show({cases: cases.length, totals});
      break;
    }
    case 'demo': {
      const file = path ?? 'build/demo.json';
      const sample = demo();
      await mkdir(dirname(file), {recursive: true});
      await write(file, sample);
      show({file, certificate: sample.certificate, checked: sample.checked, unresolved: sample.unresolved});
      break;
    }
    case 'verify-proof': {
      if (proofPath) show(verifyCertificate(await json(path), await json(proofPath), {explicit: true}));
      else {
        const example = path ? await json(path) : demo();
        if (example.position && example.version !== 1) throw new Error('Unsupported proof packet version');
        const position = example.position ?? example.before;
        const checked = verifyCertificate(position, example.certificate, {explicit: true});
        for (const field of ['verification', 'checked']) {
          if (Object.hasOwn(example, field)) {
            assert.deepEqual(example[field], checked, 'Proof packet verification mismatch');
          }
        }
        show(checked);
      }
      break;
    }
    case 'acceptance': await accept(path ?? 'evidence/full'); break;
    case 'verify': await verify(path ?? 'evidence/full'); break;
    default: throw new Error('Choose move-support, branch-overlap, symmetry, action-orbits, analyze, exact, stress, arena, prove, tree-proof, demo, verify-proof, acceptance, or verify');
  }
} catch (error) {
  // Command-line mistakes such as a missing file or malformed JSON get one line,
  // not a stack trace. Set LINEBOUND_DEBUG=1 to see where an unexpected failure came from.
  if (process.env.LINEBOUND_DEBUG) console.error(error.stack);
  else console.error('Error: ' + (error instanceof Error ? error.message : String(error)));
  process.exitCode = 1;
}
