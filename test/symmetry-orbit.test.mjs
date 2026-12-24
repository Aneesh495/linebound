import test from 'node:test';
import assert from 'node:assert/strict';
import {Board} from '../src/board.mjs';
import {describeSymmetry} from '../src/symmetry.mjs';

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
