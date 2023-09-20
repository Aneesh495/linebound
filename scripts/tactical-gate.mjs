import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {Board} from '../src/board.mjs';
import {search, tactics} from '../src/search.mjs';
import {verifyCertificate, replay} from '../src/oracle.mjs';
import {challenge} from '../src/challenge.mjs';
import {fixtures} from './profiles.mjs';

export function tacticalGate() {
  return fixtures().map(fixture => {
    const board = Board.load(fixture.position);
    const independent = replay(fixture.position);
    assert.equal(board.winner, independent.winner);
    assert.equal(board.done, false);
    const started = performance.now();
    const proof = tactics(board, {scan: 5000, fork: 32, time: 10000});
    assert.equal(proof?.kind ?? 'unknown', fixture.expected, fixture.id);
    const checked = proof ? verifyCertificate(fixture.position, proof, {explicit: true}) : null;
    let challenged = null;
    if (fixture.expected === 'unknown') {
      try { verifyCertificate(fixture.position, fixture.claim, {explicit: true}); }
      catch (error) { challenged = error.message; }
      const expected = {blocked: 'Illegal certificate root', overline: 'Claimed placement does not win', counterwin: 'Defender wins at'}[fixture.cohort];
      assert.ok(challenged?.startsWith(expected), fixture.id + ' ' + challenged);
    }
    return {id: fixture.id, inputSha: createHash('sha256').update(JSON.stringify(fixture.position)).digest('hex'), status: proof?.kind ?? 'unknown', proof, checked, challenged,
      millis: performance.now() - started};
  });
}

export function demo() {
  const before = challenge();
  const board = Board.load(before);
  const result = search(board, {time: 2000});
  assert.equal(result.status, 'proved');
  const checked = verifyCertificate(before, result.certificate, {explicit: true});
  assert.equal(checked.lines[0].length, 30);
  board.play(result.move);
  const after = board.position();
  assert.equal(replay(after).winner, 1);
  board.undo();
  board.undo();
  const adjacent = board.position();
  const unresolved = search(board, {nodes: 300, depth: 2, time: 2000});
  assert.equal(unresolved.status, 'unknown');
  return {before, certificate: result.certificate, checked, after, adjacent,
    unresolved: {status: unresolved.status, move: unresolved.move, depth: unresolved.depth}};
}
