import test from 'node:test';
import assert from 'node:assert/strict';
import {makePathCertificate,verifyPathCertificate,encodePathCertificate,decodePathCertificate}
  from '../src/path-placement-certificate.mjs';

test('detached path table and complete child scan agree across 511 masks',()=>{
  let checked=0;
  for(let n=0;n<=8;n++)for(let mask=0;mask<(1<<n);mask++){
    const rows=[Array.from({length:n},(_,i)=>(mask&(1<<i))?'.':'#').join('')];
    const c=makePathCertificate(rows);
    const text=encodePathCertificate(c);
    const decoded=decodePathCertificate(text);
    const verdict=verifyPathCertificate(rows,decoded,1_000_000);
    assert.equal(verdict.status,'verified');
    if(verdict.requiredChecks>0)assert.deepEqual(
      verifyPathCertificate(rows,decoded,verdict.requiredChecks-1),
      {status:'unknown',requiredChecks:verdict.requiredChecks});
    checked++;
  }
  assert.equal(checked,511);
});

test('certificate verifier rejects altered rows, mex, outcome, missing moves and syntax',()=>{
  const rows=['...#..','.#.'];
  const cert=makePathCertificate(rows);
  assert.equal(verifyPathCertificate(rows,cert,1000).status,'verified');
  for(const change of [
    c=>{c.rows[0]='.......';},
    c=>{c.table[2]^=1;},
    c=>{c.result.nim^=1;},
    c=>{c.result.legalMoves++;},
    c=>{c.result.winningMoves.push({row:0,column:99});},
    c=>{c.result.components[0].length++;},
    c=>{c.extra=true;}
  ]){
    const copy=structuredClone(cert);change(copy);
    assert.equal(verifyPathCertificate(rows,copy,1000).status,'rejected');
  }
  assert.equal(decodePathCertificate(encodePathCertificate(cert).trim()),null);
  assert.equal(decodePathCertificate(' '.repeat(1_000_001)),null);
});

test('hard mixed position verifies exact budget without recomputing search',()=>{
  const rows=['.'.repeat(256),'#..#....#','.'.repeat(17),'.'];
  const cert=makePathCertificate(rows);
  const result=verifyPathCertificate(rows,cert,1_000_000);
  assert.equal(result.status,'verified');
  assert.ok(cert.result.winningMoves.length>0);
  assert.deepEqual(verifyPathCertificate(rows,cert,result.requiredChecks-1),
    {status:'unknown',requiredChecks:result.requiredChecks});
});
