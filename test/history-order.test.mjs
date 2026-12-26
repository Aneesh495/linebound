import test from 'node:test';
import assert from 'node:assert/strict';
import {historyOrderDistance} from '../src/cohort_order.mjs';
import {Board} from '../src/board.mjs';

function perms(xs){
  if(!xs.length)return [[]];
  return xs.flatMap(x=>perms(xs.filter(y=>y!==x)).map(t=>[x,...t]));
}
const rules={rows:5,cols:5,k:5};
const record=(a,b)=>Board.load({version:1,rules,moves:a.flatMap((x,i)=>[x,b[i]])});
function direct(a,b){
  return a.reduce((total,x,i)=>total+a.slice(i+1).filter(y=>b.indexOf(x)>b.indexOf(y)).length,0);
}
test('same fictional placement distinguishes replay order per color',()=>{
  const a=[0,1,5],b=[12,18,24];
  const baseline=record(a,b);
  for(const x of perms(a))for(const y of perms(b)){
    const alternate=record(x,y);
    const result=historyOrderDistance(baseline,alternate);
    assert.equal(result.total,direct(a,x)+direct(b,y));
    assert.deepEqual(result,historyOrderDistance(alternate,baseline));
    assert.deepEqual(result.perColor.map(v=>v.disagreements),[direct(a,x),direct(b,y)]);
    assert.deepEqual(result.perColor.map(v=>v.parity),[direct(a,x)%2,direct(b,y)%2]);
  }
  assert.equal(historyOrderDistance(baseline,record([0,1,6],b)),null);
  assert.equal(historyOrderDistance(baseline,record(b,a)),null);
  const empty=new Board(rules);
  assert.equal(historyOrderDistance(empty,empty).total,0);
});
