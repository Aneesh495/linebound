import test from 'node:test';
import assert from 'node:assert/strict';
import {makePathCertificate,verifyPathCertificate} from '../src/path-placement-certificate.mjs';
import {pathGrundy} from '../src/path-placement-study.mjs';

test('near maximum 4096-cell mixed path verifies all 4095 literal children with exact budget',()=>{
  const rows=Array(16).fill('.'.repeat(256));
  rows[15]='.'.repeat(255)+'#';
  const cert=makePathCertificate(rows);
  assert.equal(cert.result.nim,10);
  assert.equal(cert.result.legalMoves,4095);
  // Independent Python literal child scans yield these exact coordinates.
  const expected=[3,5,11,13,37,39,45,47,71,73,79,81,105,107,113,115,
    139,141,147,149,173,175,181,183,207,209,215,217,241,243,249,251];
  assert.deepEqual(cert.result.winningMoves.map(m=>[m.row,m.column]),expected.map(c=>[15,c]));
  assert.deepEqual(verifyPathCertificate(rows,cert,16806015),{status:'unknown',requiredChecks:16806016});
  assert.deepEqual(verifyPathCertificate(rows,cert,16806016),{status:'verified',requiredChecks:16806016});
});

test('bounded length table exhibits the classical period 34 after index 52',()=>{
  const g=pathGrundy(256);
  assert.notEqual(g[51],g[85]);
  for(let n=52;n+34<=256;n++)assert.equal(g[n],g[n+34]);
  // This is only a finite control: the producer never extrapolates the table.
});
