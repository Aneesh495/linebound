import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const cli=fileURLToPath(new URL('../studies/path-placement/cli.mjs',import.meta.url));
test('actual offline path placement certificate CLI accepts exact, rejects changed and bounds work',()=>{
  const temp=mkdtempSync(join(tmpdir(),'path-placement-'));
  const rows=['...#..','.#.'];
  const run=(args,source=rows)=>spawnSync(process.execPath,[cli,...args],
    {cwd:temp,input:JSON.stringify(source),encoding:'utf8'});
  try{
    const made=run(['make']);
    assert.equal(made.status,0,made.stderr);
    const path=join(temp,'proof.json');
    writeFileSync(path,made.stdout);
    const accepted=run(['verify',path,'1000']);
    assert.equal(accepted.status,0,accepted.stderr);
    const result=JSON.parse(accepted.stdout);
    assert.equal(result.status,'verified');
    const unknown=run(['verify',path,String(result.requiredChecks-1)]);
    assert.equal(unknown.status,1);
    assert.equal(JSON.parse(unknown.stdout).status,'unknown');
    const altered=run(['verify',path,'1000'],['.......','.#.']);
    assert.equal(altered.status,1);
    assert.equal(JSON.parse(altered.stdout).status,'rejected');
    writeFileSync(path,made.stdout+' ');
    assert.equal(run(['verify',path,'1000']).status,1);
    assert.equal(run(['make'],['x']).status,1);
  }finally{rmSync(temp,{recursive:true,force:true});}
});
