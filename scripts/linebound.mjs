import {mkdir} from 'node:fs/promises';
import {dirname} from 'node:path';
import {Board} from '../src/board.mjs';
import {verifyCertificate} from '../src/oracle.mjs';
import {arena, arenaRollup} from './arena.mjs';
import {accept, json, verify, write} from './evidence.mjs';
import {exactGate} from './exact-gate.mjs';
import {stress} from './stress.mjs';
import {demo, tacticalGate} from './tactical-gate.mjs';

const [command, path, proofPath] = process.argv.slice(2);
const show = value => console.log(JSON.stringify(value, null, 2));
try {
  switch (command) {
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
        Board.load(example.before);
        show(verifyCertificate(example.before, example.certificate, {explicit: true}));
      }
      break;
    }
    case 'acceptance': await accept(path ?? 'evidence/full'); break;
    case 'verify': await verify(path ?? 'evidence/full'); break;
    default: throw new Error('Choose exact, stress, arena, prove, demo, verify-proof, acceptance, or verify');
  }
} catch (error) {
  console.error(error.stack);
  process.exitCode = 1;
}
