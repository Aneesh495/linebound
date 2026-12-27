// Detached exact mathematical certificate for the finite path-placement study.
import {analyzePathPosition,pathGrundy,validateRows} from './path-placement-study.mjs';

const MAX_TEXT=1_000_000;

export function makePathCertificate(rows) {
  validateRows(rows);
  const result=analyzePathPosition(rows);
  const max=Math.max(0,...result.components.map(c=>c.length));
  return {version:1,rows:rows.slice(),table:pathGrundy(max),result};
}

// Independent parsing of contiguous available intervals using a sentinel scan.
function segments(rows) {
  const out=[];
  rows.forEach((row,r)=>{
    let start=null;
    for(let i=0;i<=row.length;i++){
      if(row[i]==='.' && start===null) start=i;
      if(row[i]!=='.' && start!==null){out.push({row:r,start,length:i-start});start=null;}
    }
  });
  return out;
}

function rowNim(row, table) {
  let score=0, width=0;
  for(let i=0;i<=row.length;i++){
    if(row[i]==='.') width++;
    else {score ^= table[width]; width=0;}
  }
  return score;
}

function same(a,b){return JSON.stringify(a)===JSON.stringify(b);}

export function verifyPathCertificate(expectedRows, claim, budget) {
  try{validateRows(expectedRows);}catch{return {status:'rejected'};}
  if(!Number.isSafeInteger(budget)||budget<0||!claim||typeof claim!=='object'||
      claim.version!==1||!same(claim.rows,expectedRows)||!Array.isArray(claim.table)||
      !claim.result||typeof claim.result!=='object')return {status:'rejected'};
  const runs=segments(expectedRows);
  const max=Math.max(0,...runs.map(r=>r.length));
  const cells=expectedRows.reduce((n,row)=>n+row.length,0);
  const legalMoves=runs.reduce((n,r)=>n+r.length,0);
  // The independent verifier considers every local option and examines each
  // full child position. Count an explicit upper bound on scanned cells.
  const required=max*(max+1)/2+cells*legalMoves;
  if(claim.table.length!==max+1||claim.table[0]!==0||
     claim.table.some((g,n)=>!Number.isInteger(g)||g<0||g>n))return {status:'rejected'};
  if(budget<required)return {status:'unknown',requiredChecks:required};
  const table=claim.table;
  for(let n=1;n<=max;n++){
    const reachable=Array(n+1).fill(false);
    for(let pos=0;pos<n;pos++){
      // Count remaining cells left and right after literal removal interval.
      const left=pos===0?0:pos-1;
      const right=pos>=n-2?0:n-pos-2;
      const move=table[left]^table[right];
      if(move<=n)reachable[move]=true;
    }
    if(reachable[table[n]]||reachable.slice(0,table[n]).some(x=>!x))return {status:'rejected'};
  }
  const components=runs.map(run=>({...run,grundy:table[run.length]}));
  const nim=expectedRows.reduce((g,row)=>g^rowNim(row,table),0);
  const winningMoves=[];
  for(const run of runs){
    for(let i=0;i<run.length;i++){
      const col=run.start+i;
      // Literal child position, recompute all row run lengths; do not use
      // the producer's xor replacement formula or move generator.
      const next=expectedRows.slice(), row=next[run.row].split('');
      for(let j=0;j<row.length;j++)if(Math.abs(j-col)<=1)row[j]='#';
      next[run.row]=row.join('');
      const child=next.reduce((g,r)=>g^rowNim(r,table),0);
      if(child===0) winningMoves.push({row:run.row,column:col,left:Math.max(0,i-1),
        right:Math.max(0,run.length-i-2),childGrundy:0});
    }
  }
  const result={nim,outcome:nim===0?'lose':'win',components,winningMoves,legalMoves};
  return same(claim,{version:1,rows:expectedRows,table,result})?
    {status:'verified',requiredChecks:required}:{status:'rejected'};
}

export function encodePathCertificate(claim) {
  return JSON.stringify(claim)+'\n';
}

export function decodePathCertificate(text) {
  if(typeof text!=='string'||text.length>MAX_TEXT)return null;
  try {
    const value=JSON.parse(text);
    return value&&typeof value==='object'&&!Array.isArray(value)&&
      encodePathCertificate(value)===text?value:null;
  }catch{return null;}
}
