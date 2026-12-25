import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Board} from '../src/board.mjs';
import {exact} from '../src/exact.mjs';

test('reports all optimal actions rather than one arbitrary representative', () => {
  const board = new Board({rows:3, cols:3, k:3});
  const before = board.position();
  const result = exact(board, {allMoves:true, nodes:300000, time:30000});
  assert.equal(result.status, 'exact');
  assert.equal(result.value, 0);
  assert.deepEqual(result.optimalMoves, [0,1,2,3,4,5,6,7,8]);
  assert.deepEqual(result.moveValues, result.optimalMoves.map(move => ({move,value:0})));
  assert.deepEqual(board.position(), before);
});

test('support is empty at terminal positions and absent when budget is exhausted', () => {
  const board = new Board({rows:3, cols:3, k:3});
  const before=board.position();
  const partial=exact(board,{allMoves:true,nodes:1,time:30000});
  assert.equal(partial.status,'unknown');
  assert.equal('moveValues' in partial,false);
  assert.deepEqual(board.position(),before);
  for(const move of [0,3,1,4,2]) board.play(move);
  assert.deepEqual(exact(board,{allMoves:true}).optimalMoves,[]);
});

test('all-move analysis preserves ordinary chosen candidate when available',()=>{
  const board=new Board({rows:3,cols:3,k:3});
  for(const m of [0,4,1,8]) board.play(m);
  const one=exact(board);
  const many=exact(board,{allMoves:true});
  assert.equal(many.value,one.value);
  assert.ok(many.optimalMoves.includes(one.move));
  assert.equal(many.moveValues.length,[...board.legalMoves()].length);
  assert.equal(many.moveValues.find(r=>r.move===one.move).value,one.value);
});
