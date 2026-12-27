import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const expected=[
  'LICENSE','src/path-placement-certificate.mjs','src/path-placement-study.mjs',
  'studies/path-placement/README.md','studies/path-placement/cli.mjs',
  'studies/path-placement/package.mjs','test/path-placement-certificate.test.mjs',
  'test/path-placement-cli.test.mjs','test/path-placement-large.test.mjs','test/path-placement-package.test.mjs',
  'test/path-placement-study.test.mjs'
];
const run=(command,args,cwd)=>{const env={...process.env};delete env.NODE_TEST_CONTEXT;
  const r=spawnSync(command,args,{cwd,encoding:'utf8',env});
  assert.equal(r.status,0,r.stderr+'\n'+r.stdout);return r.stdout;};
test('reproducible isolated source package runs relocated native game, certificate and entrypoint',()=>{
  const temp=mkdtempSync(join(tmpdir(),'path-source-'));
  try{
    const a=join(temp,'a.tar'),b=join(temp,'b.tar'),c=join(temp,'c.tar');
    const packageScript='studies/path-placement/package.mjs';
    run(process.execPath,[packageScript,a],root);
    run(process.execPath,[packageScript,b],root);
    assert.deepEqual(readFileSync(a),readFileSync(b));
    const inventory=run('tar',['-tf',a],temp).trim().split('\n');
    assert.deepEqual(inventory,expected);
    const child=join(temp,'source');mkdirSync(child);
    run('tar',['-xf',a,'-C',child],temp);
    for(const name of expected)assert.deepEqual(readFileSync(join(child,name)),readFileSync(join(root,name)));
    run(process.execPath,[packageScript,c],child);
    assert.deepEqual(readFileSync(a),readFileSync(c));
    const result=run(process.execPath,['--test','--test-reporter=tap','test/path-placement-study.test.mjs',
      'test/path-placement-certificate.test.mjs','test/path-placement-cli.test.mjs','test/path-placement-large.test.mjs'],child);
    assert.match(result,/every mask through length 12/);
    assert.match(result,/actual offline path placement certificate CLI/);
    assert.match(result,/detached path table and complete child scan/);
    assert.match(result,/near maximum 4096-cell mixed path/);
  }finally{rmSync(temp,{recursive:true,force:true});}
});
