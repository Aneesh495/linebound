#!/usr/bin/env node
// Standalone mathematical game, no alignment-engine or network dependency.
import {createReadStream} from 'node:fs';
import {makePathCertificate,encodePathCertificate,decodePathCertificate,verifyPathCertificate}
  from '../../src/path-placement-certificate.mjs';

async function readBounded(stream) {
  const chunks=[]; let size=0;
  for await (const chunk of stream) {
    size+=chunk.length;
    if(size>1_000_000)throw new Error('Study input too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function main(args) {
  if(args.length===1&&args[0]==='make'){
    const rows=JSON.parse(await readBounded(process.stdin));
    process.stdout.write(encodePathCertificate(makePathCertificate(rows)));
  }else if(args.length===3&&args[0]==='verify'){
    const budget=Number(args[2]);
    if(!Number.isSafeInteger(budget)||budget<0)throw new Error('Invalid verification budget');
    const rows=JSON.parse(await readBounded(process.stdin));
    const claim=decodePathCertificate(await readBounded(createReadStream(args[1])));
    const result=verifyPathCertificate(rows,claim,budget);
    process.stdout.write(JSON.stringify(result)+'\n');
    if(result.status!=='verified')process.exitCode=1;
  }else{
    throw new Error('Usage: path-placement make < rows.json | path-placement verify CERT BUDGET < rows.json');
  }
}
main(process.argv.slice(2)).catch(error=>{console.error(error.message);process.exitCode=1;});
