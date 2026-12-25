import test from 'node:test';
import assert from 'node:assert/strict';
import {Board} from '../src/board.mjs';
import {branchOverlap} from '../src/branch-overlap.mjs';

function naive(rules,moves,depth) {
  const n=rules.rows*rules.cols, b=Array(n).fill(0);
  for (const x of rules.blocked??[]) b[x]=3;
  for (const [i,x] of moves.entries()) b[x]=i%2+1;
  const won=(cells,id,side)=>{
    const row=Math.floor(id/rules.cols),col=id%rules.cols;
    for (const [dr,dc] of [[1,0],[0,1],[1,1],[1,-1]]) {
      let size=1;
      for (const sign of [-1,1]) {
        let y=row+sign*dr,x=col+sign*dc;
        while(y>=0&&y<rules.rows&&x>=0&&x<rules.cols&&cells[y*rules.cols+x]===side) {
          size++;y+=sign*dr;x+=sign*dc;
        }
      }
      if (rules.win==='exact'?size===rules.k:size>=rules.k) return true;
    }
    return false;
  };
  const rootDone=moves.length&&won(b,moves.at(-1),(moves.length-1)%2+1);
  const layers=Array.from({length:depth},()=>new Map());
  function walk(cells,level,first,done) {
    if(level) {
      const key=cells.join('');
      const s=layers[level-1].get(key)??new Set();
      s.add(first); layers[level-1].set(key,s);
    }
    if(level===depth||done)return;
    for(let i=0;i<n;i++)if(!cells[i]) {
      const candidate=cells.slice(),side=(moves.length+level)%2+1;
      candidate[i]=side;walk(candidate,level+1,level?first:i,won(candidate,i,side));
    }
  }
  walk(b,0,-1,rootDone);
  return layers.map((layer,i)=>{
    const roots=Array.from({length:n},(_,move)=>({move,positions:0,exclusive:0})).filter(x=>!b[x.move]&&!rootDone);
    let shared=0,maxSupport=0;
    for(const s of layer.values()) {
      shared+=s.size>1; maxSupport=Math.max(maxSupport,s.size);
      for(const r of roots) if(s.has(r.move)){r.positions++;if(s.size===1)r.exclusive++;}
    }
    return {depth:i+1,positions:layer.size,shared,maxSupport,roots};
  });
}
test('root action overlap is exact against a history tree',()=>{
  for(const [rules,moves,depth] of [
    [{rows:3,cols:3,k:3},[],4],
    [{rows:3,cols:3,k:3,blocked:[8]},[0,4],3],
    [{rows:2,cols:3,k:2,win:'exact'},[0,5],3],
    [{rows:3,cols:3,k:3},[0,3,1,4,2],2],
  ]) {
    const board=Board.load({version:1,rules,moves});
    const before=board.position();
    assert.deepEqual(branchOverlap(board,depth).layers,naive(rules,moves,depth));
    assert.deepEqual(board.position(),before);
  }
  const row=branchOverlap(new Board({rows:3,cols:3,k:3}),3).layers.at(-1);
  assert.equal(row.positions,252);assert.equal(row.shared,252);assert.equal(row.maxSupport,2);
});
test('bounded depth and rule-specific opening are preserved',()=>{
  const b=new Board({rows:3,cols:3,k:3,opening:'center'});
  assert.deepEqual(branchOverlap(b,3).layers.map(r=>r.roots.map(x=>x.move)),[[4],[4],[4]]);
  for(const depth of [0,6,1.3,NaN])assert.throws(()=>branchOverlap(b,depth),RangeError);
  assert.throws(()=>branchOverlap(new Board({rows:5,cols:4,k:3}),2),RangeError);
});
