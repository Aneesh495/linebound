import test from 'node:test';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {Board} from '../src/board.mjs';
import {placementOrderProfile} from '../src/cohort_order.mjs';
import {describeSymmetry, describeActionOrbits, describeCohortOrbits} from '../src/symmetry.mjs';

const make=(rules,moves=[])=>Board.load({version:1,rules,moves});

test('actual rule symmetry and position stabilizer determine orbit size',()=>{
  const open=make({rows:3,cols:3,k:3},[0]);
  assert.deepEqual(describeSymmetry(open),{applicable:true,group:8,stabilizer:2,orbit:4,canonical:describeSymmetry(open).canonical});
  const reflected=make({rows:3,cols:3,k:3},[8]);
  assert.equal(describeSymmetry(open).canonical,describeSymmetry(reflected).canonical);
  const blocked=make({rows:3,cols:3,k:3,blocked:[0,1]},[4]);
  const d=describeSymmetry(blocked);
  assert.equal(d.group,1);
  assert.equal(d.orbit,1);
  assert.equal(d.stabilizer,1);
  const center=make({rows:3,cols:3,k:3,opening:'center'},[4]);
  assert.equal(describeSymmetry(center).stabilizer,8);
  const narrow=make({rows:1,cols:4,k:3});
  assert.equal(describeSymmetry(narrow).group,2); // distinct maps, not duplicate transformations
  assert.equal(describeSymmetry(narrow).orbit,1);
  assert.equal(describeSymmetry(make({rows:9,cols:9,k:3})).applicable,false);
});

function checkActionPartition(board) {
  const report=describeActionOrbits(board);
  const legal=[...board.legalMoves()];
  assert.deepEqual(report.legal,legal);
  assert.deepEqual(report.orbits.flat().sort((a,b)=>a-b),legal);
  assert.equal(report.fixedCounts.reduce((a,b)=>a+b,0),report.stabilizer*report.orbits.length);
  return report;
}

test('legal-action equivalence fixes colors, walls, opening and terminal state',()=>{
  const rules={rows:3,cols:3,k:3};
  const empty=checkActionPartition(make(rules));
  assert.deepEqual(empty.orbits,[[0,2,6,8],[1,3,5,7],[4]]);
  const colored=checkActionPartition(make(rules,[0,2]));
  assert.equal(colored.stabilizer,1);
  assert.ok(colored.orbits.every(x=>x.length===1));
  const wall=checkActionPartition(make({...rules,blocked:[0,1]},[4]));
  assert.equal(wall.stabilizer,1);
  const opening=checkActionPartition(make({...rules,opening:'center'}));
  assert.deepEqual(opening.orbits,[[4]]);
  const terminal=checkActionPartition(make(rules,[0,3,1,4,2]));
  assert.deepEqual(terminal.orbits,[]);
  const narrow=checkActionPartition(make({rows:1,cols:4,k:3}));
  assert.equal(narrow.stabilizer,2);
  assert.deepEqual(narrow.orbits,[[0,3],[1,2]]);
  assert.equal(describeActionOrbits(make({rows:9,cols:9,k:3})).applicable,false);
});

test('actual reachable three-by-three action partitions match a component oracle',()=>{
  const transforms=[
    (r,c)=>[r,c],(r,c)=>[2-r,c],(r,c)=>[r,2-c],(r,c)=>[2-r,2-c],
    (r,c)=>[c,r],(r,c)=>[c,2-r],(r,c)=>[2-c,r],(r,c)=>[2-c,2-r]
  ].map(fn=>Array.from({length:9},(_,i)=>{const [r,c]=fn(Math.floor(i/3),i%3);return 3*r+c;}));
  const board=make({rows:3,cols:3,k:3});
  const seen=new Set();
  function walk(depth) {
    const key=Array.from({length:9},(_,i)=>board.get(i)).join('');
    if (seen.has(key)) return;
    seen.add(key);
    const legal=[...board.legalMoves()];
    const maps=transforms.filter(m=>m.every((j,i)=>board.get(i)===board.get(j)));
    const expected=[];
    const todo=new Set(legal);
    while(todo.size) {
      const first=todo.values().next().value;
      const queue=[first];
      todo.delete(first);
      for(const item of queue) for(const map of maps) {
        const next=map[item];if(todo.delete(next))queue.push(next);
      }
      expected.push(queue.sort((a,b)=>a-b));
    }
    assert.deepEqual(checkActionPartition(board).orbits,expected);
    if(depth<5) for(const move of legal) {board.play(move);walk(depth+1);board.undo();}
  }
  walk(0);
  assert.ok(seen.size>1000);
});

test('action-orbits CLI emits current legal partition without altering state-orbit output',()=>{
  const dir=mkdtempSync(join(tmpdir(),'linebound-orbits-'));
  try {
    const path=join(dir,'board.json');
    const position={version:1,rules:{rows:3,cols:3,k:3},moves:[0,2]};
    writeFileSync(path,JSON.stringify(position));
    const result=spawnSync(process.execPath,['scripts/linebound.mjs','action-orbits',path],
      {encoding:'utf8',timeout:5000});
    assert.equal(result.status,0,result.stderr);
    assert.deepEqual(JSON.parse(result.stdout),describeActionOrbits(Board.load(position)));
    const prior=spawnSync(process.execPath,['scripts/linebound.mjs','symmetry',path],
      {encoding:'utf8',timeout:5000});
    assert.equal(prior.status,0,prior.stderr);
    assert.deepEqual(JSON.parse(prior.stdout),describeSymmetry(Board.load(position)));
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test('cohort coverage separates duplicate snapshots, partial orbits and actual raw multiplicity',()=>{
  const rules={rows:3,cols:3,k:3};
  const matrices=Array.from({length:9},(_,i)=>make(rules,[i]));
  const all=describeCohortOrbits(matrices);
  assert.equal(all.uniqueObserved,9);
  assert.equal(all.group,8);
  assert.equal(all.representedOrbits,3);
  assert.equal(all.closureSize,9);
  assert.equal(all.closedUnderSymmetry,true);
  assert.deepEqual(all.orbits.map(x=>x.orbitSize).sort((a,b)=>a-b),[1,4,4]);
  const partial=describeCohortOrbits([matrices[0],matrices[0],matrices[1],matrices[4]]);
  assert.equal(partial.uniqueObserved,3);
  assert.equal(partial.duplicates,1);
  assert.equal(partial.representedOrbits,3);
  assert.equal(partial.closureSize,9);
  assert.equal(partial.missing,6);
  assert.equal(partial.closedUnderSymmetry,false);
  assert.deepEqual(partial.orbits.map(x=>x.missing).sort((a,b)=>a-b),[0,3,3]);
  assert.equal(describeCohortOrbits([matrices[0],make({...rules,opening:'center'},[4])]),null);
});

test('every one-stone cohort agrees with independent geometric orbit coverage',()=>{
  const rules={rows:3,cols:3,k:3};
  const boards=Array.from({length:9},(_,i)=>make(rules,[i]));
  const groups=[[0,2,6,8],[1,3,5,7],[4]];
  for(let mask=1;mask<512;mask++){
    const chosen=boards.filter((_,i)=>mask&(1<<i));
    const report=describeCohortOrbits(chosen);
    const counts=groups.map(g=>g.filter(i=>mask&(1<<i)).length);
    const projected=groups.filter((_,i)=>counts[i]>0);
    const closure=projected.reduce((sum,g)=>sum+g.length,0);
    assert.equal(report.uniqueObserved,chosen.length);
    assert.equal(report.representedOrbits,projected.length);
    assert.equal(report.closureSize,closure);
    assert.equal(report.missing,closure-chosen.length);
    assert.equal(report.closedUnderSymmetry,closure===chosen.length);
  }
  const thin=describeCohortOrbits([make({rows:1,cols:4,k:3},[0])]);
  assert.equal(thin.group,2);
  assert.equal(thin.closureSize,2);
  assert.equal(thin.missing,1);
});


test('placement inclusion width exceeds ply layers in an observed fictional cohort',()=>{
  const rules={rows:3,cols:3,k:3};
  const cohort=[[0],[1],[2],[3,4],[5,6]].map(m=>make(rules,m));
  const report=placementOrderProfile(cohort);
  assert.equal(report.width,5);
  assert.equal(report.plyLayerLowerBound,3);
  assert.equal(report.antichain.length,5);
  assert.deepEqual(placementOrderProfile([...cohort].reverse()),report);
  assert.deepEqual(placementOrderProfile([...cohort,cohort[0]]),report);
  assert.equal(placementOrderProfile([cohort[0],make({rows:4,cols:4,k:3})]),null);
});

test('observed placement-order witnesses agree with all 256 subset cohorts',()=>{
  const rules={rows:3,cols:3,k:3};
  const states=[[],[0],[1],[2],[3,4],[5,6],[0,4],[0,4,1]].map(m=>make(rules,m));
  const strict=(a,b)=>a.stones.size<b.stones.size&&[...a.stones].every(([i,s])=>b.stones.get(i)===s);
  const key=b=>JSON.stringify([...b.stones].sort((a,b)=>a[0]-b[0]));
  for(let mask=0;mask<256;mask++){
    const cohort=states.filter((_,i)=>mask>>i&1);
    let oracle=0;
    for(let sub=0;sub<(1<<cohort.length);sub++){
      const chosen=cohort.filter((_,i)=>sub>>i&1);
      if(chosen.every(a=>chosen.every(b=>!strict(a,b))))oracle=Math.max(oracle,chosen.length);
    }
    const r=placementOrderProfile(cohort);
    assert.equal(r.width,oracle);
    assert.equal(r.antichain.length,oracle);
    assert.equal(r.chains.length,oracle);
    assert.ok(r.plyLayerLowerBound<=oracle);
    assert.deepEqual(r.chains.flat().sort(),cohort.map(key).sort());
    const map=new Map(cohort.map(b=>[key(b),b]));
    assert.ok(r.antichain.every(a=>r.antichain.every(b=>!strict(map.get(a),map.get(b)))));
    assert.ok(r.chains.every(chain=>chain.every((b,i)=>i===0||strict(map.get(chain[i-1]),map.get(b)))));
  }
});
