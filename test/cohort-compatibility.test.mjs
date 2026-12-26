import test from 'node:test';
import assert from 'node:assert/strict';
import {placementCompatibilityProfile} from '../src/cohort_order.mjs';
import {Board} from '../src/board.mjs';

test('exact consensus groups distinguish placement compatibility from greedy count',()=>{
  const edges=[[0,3],[0,5],[1,2],[1,4],[2,5],[3,4],[4,5]];
  // A purely mathematical snapshot cohort: unique coordinate per conflicting pair.
  // Not presented as game-legal or reachable positions.
  const snapshots=Array.from({length:6},()=>({rules:{rows:3,cols:3,k:3},stones:new Map()}));
  edges.forEach(([a,b],i)=>{snapshots[a].stones.set(i,1);snapshots[b].stones.set(i,2);});
  const r=placementCompatibilityProfile(snapshots);
  assert.equal(r.minimum,2);
  assert.equal(r.greedyCount,4);
  assert.equal(r.groups.flatMap(g=>g.members).length,6);
  for(const group of r.groups) for(const i of group.members)
    for(const [id,side] of snapshots[i].stones) assert.equal(new Map(group.union).get(id),side);
});

test('compatible unions of actual board snapshots and independent small color oracle',()=>{
  const rules={rows:3,cols:3,k:3};
  const boards=[[0,1],[1,0],[2,3],[3,2]].map(moves=>Board.load({version:1,rules,moves}));
  const conflict=(a,b)=>[...a.stones].some(([id,side])=>b.stones.has(id)&&b.stones.get(id)!==side);
  for(let mask=0;mask<16;mask++){
    const xs=boards.filter((_,i)=>mask&(1<<i));
    let expected=xs.length;
    for(let word=0;word<4**xs.length;word++){
      const cs=xs.map((_,i)=>Math.floor(word/4**i)%4);
      if(xs.every((a,i)=>xs.every((b,j)=>cs[i]!==cs[j]||!conflict(a,b))))
        expected=Math.min(expected,new Set(cs).size);
    }
    const r=placementCompatibilityProfile(xs);
    assert.equal(r.minimum,expected);
    for(const group of r.groups)
      for(const i of group.members)for(const [id,side] of xs[i].stones)
        assert.equal(new Map(group.union).get(id),side);
  }
  assert.equal(placementCompatibilityProfile(Array(9).fill(boards[0])),null);
});
