import test from 'node:test';
import assert from 'node:assert/strict';
import { Board } from '../src/board.mjs';
import { bestWindows } from '../src/threats.mjs';
import { AXES } from '../src/rules.mjs';

// Literal enumeration, with no prefix sums or dominance pruning.
function literal(board, id, player) {
  const {k,win,cols}=board.rules;
  const [r,c]=board.xy(id), out=[];
  for (let axis=0;axis<AXES.length;axis++) {
    const [dr,dc]=AXES[axis]; let best;
    for(let left=1-k;left<=0;left++){
      const entries=Array.from({length:k},(_,i)=>board.id(r+(left+i)*dr,c+(left+i)*dc));
      if(entries.some(v=>v<0)) continue;
      const values=entries.map(v=>v===id?player:board.get(v));
      if(values.some(v=>v!==0&&v!==player))continue;
      if(win==='exact'&&(board.get(board.id(r+(left-1)*dr,c+(left-1)*dc))===player||
        board.get(board.id(r+(left+k)*dr,c+(left+k)*dc))===player))continue;
      const stones=values.filter(v=>v===player).length;
      if(!best||stones>best.stones)best={axis,start:entries[0],end:entries.at(-1),step:dr*cols+dc,stones,holes:entries.filter((_,i)=>!values[i])};
    }
    if(best)out.push(best);
  }
  return out;
}

test('dominated exact windows skip endpoint reads and preserve stable witnesses',()=>{
  const b=new Board({rows:21,cols:21,k:10,win:'exact'}), id=b.id(10,10);
  const expected=literal(b,id,1);
  let count=0;const get=b.get.bind(b);b.get=i=>{count++;return get(i);};
  assert.deepEqual(bestWindows(b,id,1),expected);
  assert.equal(count,80); // 4*(18 line cells + 2 endpoint reads); literal previous path 152.
});

test('dominance pruning equals literal windows on blocked and exact-overrun profiles',()=>{
  let seed=8923;
  const next=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
  let comparisons=0;
  for(const win of ['exact','at-least'])for(const k of [1,2,3,5,8,12]){
    for(let sample=0;sample<24;sample++){
      const b=new Board({rows:7,cols:11,k,win,blocked:[0,76]});
      for(let i=1;i<76;i++) {const v=next(9);if(v===1||v===2)b.write(i,v);}
      for(const player of [1,2])for(let j=0;j<6;j++){
        const id=1+next(75);if(b.get(id)!==0)continue;
        assert.deepEqual(bestWindows(b,id,player),literal(b,id,player)); comparisons++;
      }
    }
  }
  assert.ok(comparisons>2400);
});
