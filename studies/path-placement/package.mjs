// Reproducible source-only USTAR archive for the standalone mathematical study.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const ROOT=new URL('../../',import.meta.url);
const FILES=[
  'LICENSE',
  'src/path-placement-certificate.mjs',
  'src/path-placement-study.mjs',
  'studies/path-placement/README.md',
  'studies/path-placement/cli.mjs',
  'studies/path-placement/package.mjs',
  'test/path-placement-certificate.test.mjs',
  'test/path-placement-cli.test.mjs',
  'test/path-placement-large.test.mjs',
  'test/path-placement-package.test.mjs',
  'test/path-placement-study.test.mjs'
];

function header(name,size) {
  const h=Buffer.alloc(512);
  h.write(name,0,100,'ascii');
  function octal(offset,width,value){
    const valueText=value.toString(8).padStart(width-1,'0');
    h.write(valueText+'\0',offset,width,'ascii');
  }
  octal(100,8,0o644); octal(108,8,0); octal(116,8,0);
  octal(124,12,size); octal(136,12,0);
  h.fill(32,148,156); h.write('0',156,1,'ascii');
  h.write('ustar\0',257,6,'ascii');h.write('00',263,2,'ascii');
  const checksum=h.reduce((a,b)=>a+b,0);
  h.write(checksum.toString(8).padStart(6,'0')+'\0 ',148,8,'ascii');
  return h;
}

if(process.argv.length===3 && (process.argv[2]==='--help' || process.argv[2]==='-h')) {
  console.log('usage: node studies/path-placement/package.mjs OUTPUT.tar');
}else if(process.argv.length!==3 || process.argv[2].startsWith('-')) {
  console.error('usage: node studies/path-placement/package.mjs OUTPUT.tar');
  process.exitCode=1;
}else{
  const blocks=[];
  for(const name of FILES){
    const data=readFileSync(fileURLToPath(new URL(name,ROOT)));
    blocks.push(header(name,data.length),data,Buffer.alloc((512-(data.length%512))%512));
  }
  blocks.push(Buffer.alloc(1024));
  const bytes=Buffer.concat(blocks);
  writeFileSync(process.argv[2],bytes);
  console.log(createHash('sha256').update(bytes).digest('hex'));
}
