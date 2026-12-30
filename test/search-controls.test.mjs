import test from 'node:test';
import assert from 'node:assert/strict';
import {Board} from '../src/board.mjs';
import {rank, search, tactics} from '../src/search.mjs';
import {exact} from '../src/exact.mjs';

test('bounded search rejects malformed work controls before traversal and preserves the board', () => {
  const board=new Board({rows:6,cols:6,k:4});
  board.play(board.id(2,2));
  board.play(board.id(2,3));
  const initial=board.position();
  for (const bad of [{width:0},{width:1.5},{scan:NaN},{depth:-1},{fork:Infinity},{chains:-1},{horizonFork:'3'},{chainNodes:NaN}]) {
    assert.throws(()=>search(board,{...bad,allowExact:false}),RangeError);
    assert.deepEqual(board.position(),initial);
  }
  assert.throws(()=>rank(board,{width:0}),RangeError);
  assert.throws(()=>rank(board,{scan:Infinity}),RangeError);
  assert.throws(()=>tactics(board,{deadline:NaN}),RangeError);
  const fallback=search(board,{depth:0,scan:0,fork:0,horizonFork:0,chains:0,nodes:0,time:0,allowExact:false});
  assert.ok(board.legal(fallback.move));
  assert.equal(fallback.status,'unknown');
  assert.deepEqual(board.position(),initial);
});

// An already-expired caller deadline is deterministic: neither a small exact
// search nor the large-board tactical path may start work beyond it.
test('caller deadline bounds both exact and tactical phases of search', () => {
  for (const size of [3, 9]) {
    const board = new Board({rows:size, cols:size, k:3});
    for (const id of [0,size,1,size+1]) board.play(id);
    const before = [board.position(), board.hash, [...board.longest]];
    for (const allowExact of [true, false]) {
      const stopped = search(board, {deadline:-1, time:5000, allowExact});
      assert.equal(stopped.status, 'unknown');
      assert.equal(stopped.nodes, 0);
      assert.equal(stopped.timedOut, true);
      assert.ok(board.legal(stopped.move));
      assert.deepEqual([board.position(),board.hash,board.longest],before);
    }
    if (size === 3) {
      assert.equal(exact(board, {deadline:-1,time:5000}).status, 'unknown');
      assert.throws(() => exact(board, {deadline:NaN}), RangeError);
    }
    const positive = search(board, {deadline:Infinity,time:5000});
    assert.equal(positive.outcome, 'win');
    assert.equal(positive.move, 2);
    assert.deepEqual([board.position(),board.hash,board.longest],before);
  }
});

test('zero fork width disables fork expansion but keeps immediate proof', () => {
  const quiet = new Board({rows:5, cols:5, k:3});
  for (const id of [0, 5, 24, 6]) quiet.play(id);
  const before = [quiet.position(), quiet.hash, [...quiet.longest]];
  assert.equal(tactics(quiet, {fork:0, deadline:Infinity}), null);
  assert.deepEqual([quiet.position(), quiet.hash, quiet.longest], before);

  const immediate = new Board({rows:5, cols:5, k:3});
  for (const id of [0, 5, 1, 6]) immediate.play(id);
  const witness = tactics(immediate, {fork:0, deadline:Infinity});
  assert.equal(witness?.kind, 'immediate');
  assert.equal(witness?.move, 2);
});
