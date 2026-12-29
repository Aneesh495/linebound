import test from 'node:test';
import assert from 'node:assert/strict';
import {Board} from '../src/board.mjs';
import {search} from '../src/search.mjs';

const center = b => Math.floor(b.rules.rows/2)*b.rules.cols+Math.floor(b.rules.cols/2);
test('large forced-center opening yields a one-probe immediate proof',()=>{
  for(const opening of ['center','center-reply']) {
    const board=new Board({rows:1000,cols:1000,k:1,opening,blocked:[0,1]});
    const literal=center(board);
    const result=search(board,{allowExact:false,drawProof:false,fork:0,scan:1,time:1000,nodes:0});
    assert.equal(result.status,'proved');
    assert.equal(result.outcome,'win');
    assert.equal(result.move,literal);
    assert.equal(result.certificate.kind,'immediate');
    assert.equal(board.ply,0);
    let probes=0;const original=board.legal.bind(board);
    board.legal=(...args)=>{probes++;return original(...args)};
    assert.deepEqual([...board.legalMoves()],[literal]);
    assert.equal(probes,1);
  }
});
test('forced-center and hypothetical next-ply support match literal scanning',()=>{
  for(const rows of [1,3,4,7]) for(const cols of [1,4,6])
    for(const opening of ['free','center','center-reply']) {
      const rules={rows,cols,k:1,opening,blocked:[]};
      let b;try{b=new Board(rules)}catch(e){if(opening==='center-reply')continue;throw e}
      for(const ply of [0,1,2]) for(const player of [1,2]) {
        const expected=Array.from({length:b.area},(_,id)=>id).filter(id=>b.legal(id,ply)&&b.winsAt(id,player));
        assert.deepEqual([...b.immediate(player,ply)],expected);
      }
      const expected=Array.from({length:b.area},(_,id)=>id).filter(id=>b.legal(id));
      assert.deepEqual([...b.legalMoves()],expected);
      if(expected.length){b.play(expected[0]);assert.deepEqual([...b.immediate()],[]);assert.deepEqual([...b.legalMoves()],[]);b.undo()}
      assert.deepEqual([...b.legalMoves()],expected);
    }
});
