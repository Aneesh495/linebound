import test from 'node:test';
import assert from 'node:assert/strict';
import {pathGrundy,availableRuns,analyzePathPosition,movePosition} from '../src/path-placement-study.mjs';

// Independent literal mask game: remove the chosen bit and its neighbors,
// without component decomposition or the producer's table.
function directMask(n) {
  const cache=new Map([[0,0]]);
  function solve(mask) {
    if(cache.has(mask)) return cache.get(mask);
    const values=new Set();
    for(let i=0;i<n;i++) if(mask & (1<<i)) {
      const removed=(1<<i)|(i>0?1<<(i-1):0)|(i+1<n?1<<(i+1):0);
      values.add(solve(mask & ~removed));
    }
    let g=0; while(values.has(g))g++;
    cache.set(mask,g); return g;
  }
  return solve;
}
function rowFor(n,mask){return Array.from({length:n},(_,i)=>(mask&(1<<i))?'.':'#').join('');}

test('every mask through length 12 agrees with independent literal game and move oracle',()=>{
  let total=0;
  for(let n=0;n<=12;n++){
    const solve=directMask(n);
    for(let mask=0;mask<(1<<n);mask++){
      const row=rowFor(n,mask), report=analyzePathPosition([row]);
      assert.equal(report.nim,solve(mask));
      const expected=[];
      for(let i=0;i<n;i++)if(row[i]==='.'){
        const removed=(1<<i)|(i>0?1<<(i-1):0)|(i+1<n?1<<(i+1):0);
        if(solve(mask&~removed)===0) expected.push(i);
      }
      assert.deepEqual(report.winningMoves.map(m=>m.column),expected);
      assert.equal(report.outcome,expected.length?'win':'lose');
      total++;
    }
  }
  assert.equal(total,8191);
});

test('disjoint rows equal literal separated path for all 256 paired masks',()=>{
  const solve=directMask(9);
  for(let a=0;a<16;a++)for(let b=0;b<16;b++){
    const rows=[rowFor(4,a),rowFor(4,b)];
    assert.equal(analyzePathPosition(rows).nim,solve(a|(b<<5)));
  }
  assert.deepEqual(availableRuns(['..#...','##.']),[
    {row:0,start:0,length:2},{row:0,start:3,length:3},{row:1,start:2,length:1}
  ]);
});

test('hard length 256 exact mex and winning child controls with bounds',()=>{
  const table=pathGrundy(256);
  const rows=['.'.repeat(256),'.'.repeat(17),'#..#....#'];
  const report=analyzePathPosition(rows);
  for(const move of report.winningMoves) assert.equal(analyzePathPosition(movePosition(rows,move.row,move.column)).nim,0);
  assert.equal(table.length,257);
  assert.equal(table[256],3);
  assert.equal(report.nim,0);
  const winning=[...rows,'.'];
  const next=analyzePathPosition(winning);
  assert.equal(next.nim,1);
  assert.ok(next.winningMoves.length>0);
  for(const move of next.winningMoves) assert.equal(analyzePathPosition(movePosition(winning,move.row,move.column)).nim,0);
  assert.equal(report.legalMoves,279);
  assert.throws(()=>analyzePathPosition(['x']));
  assert.throws(()=>analyzePathPosition(['.'.repeat(257)]));
  assert.throws(()=>analyzePathPosition(Array(17).fill('.'.repeat(256))));
  assert.throws(()=>movePosition(['#'],0,0));
});


test('sparse synthetic row arrays fail the study domain check',()=>{
  const emptyRows=Array(2);
  assert.throws(()=>availableRuns(emptyRows),RangeError);
  const sparse=['..','#.'];
  delete sparse[1];
  assert.throws(()=>analyzePathPosition(sparse),RangeError);
  assert.deepEqual(availableRuns(['','..']),[{row:1,start:0,length:2}]);
});
