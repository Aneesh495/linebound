import assert from 'node:assert/strict';
import test from 'node:test';
import {Board} from '../src/board.mjs';
import {exact} from '../src/exact.mjs';

// Independent exhaustive array oracle: no frontier index, endpoint intervals,
// symmetry, board mutation, or early win cutoff. Inputs are after opening.
function literal(board) {
  const {rows, cols, k, win} = board.rules;
  const cells = Array.from({length: rows*cols},(_,id)=>board.get(id));
  const memo = new Map();
  const wins = (id,player) => {
    const r=Math.floor(id/cols),c=id%cols;
    for(const [dr,dc] of [[0,1],[1,0],[1,1],[1,-1]]) {
      let count=1;
      for(const direction of [-1,1]){
        let y=r+direction*dr,x=c+direction*dc;
        while(y>=0&&y<rows&&x>=0&&x<cols&&cells[y*cols+x]===player){
          count++; y+=direction*dr; x+=direction*dc;
        }
      }
      if(win==='exact'?count===k:count>=k)return true;
    }
    return false;
  };
  const solve=player=>{
    const key=player+':'+cells.join('');
    if(memo.has(key))return memo.get(key);
    let value=-2;
    for(let id=0;id<cells.length;id++) if(cells[id]===0){
      cells[id]=player;
      const child=wins(id,player)?1:(-solve(3-player)||0);
      cells[id]=0;
      value=Math.max(value,child);
    }
    if(value===-2)value=0;
    memo.set(key,value);
    return value;
  };
  const moveValues=[];
  for(let id=0;id<cells.length;id++)if(cells[id]===0){
    const player=board.turn;
    cells[id]=player;
    const value=wins(id,player)?1:(-solve(3-player)||0);
    cells[id]=0;
    moveValues.push({move:id,value});
  }
  const value=Math.max(...moveValues.map(x=>x.value));
  return {value,moveValues,optimalMoves:moveValues.filter(x=>x.value===value).map(x=>x.move)};
}

test('indexed immediate-win cutoff preserves literal minimax support and exact ties',()=>{
  let seed=3;
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0);
  let cases=0,nodes=0;
  for(const win of ['exact','at-least']){
    let group=0,visits=0;
    for(let i=0;i<100;i++){
      const board=new Board({rows:3,cols:4,k:3,win,blocked:i%4===0?[0,11]:[]});
      const steps=4+rng()%5;
      for(let j=0;j<steps&&!board.done;j++){
        const legal=[...board.legalMoves()];
        board.play(legal[rng()%legal.length]);
      }
      if(board.done)continue;
      const before=board.position(),hash=board.hash,expected=literal(board);
      const result=exact(board,{allMoves:true,nodes:300000,time:30000});
      assert.equal(result.status,'exact');
      assert.deepEqual({value:result.value,moveValues:result.moveValues,optimalMoves:result.optimalMoves},expected);
      assert.equal(result.move,expected.optimalMoves[0]);
      assert.deepEqual(board.position(),before);
      assert.equal(board.hash,hash);
      group++;visits+=result.nodes;
    }
    cases+=group;nodes+=visits;
    console.log(`exact immediate cutoff ${win}: ${group} literal positions, ${visits} visited nodes`);
  }
  assert.equal(cases,158);
  // Same seeded cohort on previous current main: 15,771 nodes. Structural
  // budget is conservative and independent of clock speed.
  assert.ok(nodes<6000, `expected substantive node reduction; visited ${nodes}`);
});

test('two distinct future opponent wins prove loss without searching all blocking replies',()=>{
  let seed=991;
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0);
  let cases=0,nodes=0;
  for(const win of ['exact','at-least']){
    let group=0,visits=0;
    for(let i=0;i<140;i++){
      const board=new Board({rows:3,cols:4,k:3,win,blocked:i%4===0?[0,11]:[]});
      const steps=4+rng()%5;
      for(let j=0;j<steps&&!board.done;j++){
        const legal=[...board.legalMoves()];
        board.play(legal[rng()%legal.length]);
      }
      if(board.done)continue;
      const before=board.position(),hash=board.hash,expected=literal(board);
      const result=exact(board,{allMoves:true,nodes:300000,time:30000});
      assert.equal(result.status,'exact');
      assert.deepEqual({value:result.value,moveValues:result.moveValues,optimalMoves:result.optimalMoves},expected);
      assert.equal(result.move,expected.optimalMoves[0]);
      assert.deepEqual(board.position(),before);
      assert.equal(board.hash,hash);
      group++;visits+=result.nodes;
    }
    cases+=group;nodes+=visits;
    console.log(`double-threat cutoff ${win}: ${group} literal positions, ${visits} visited nodes`);
  }
  assert.equal(cases,214);
  // Previous current main (own immediate cutoff only): 6,593 nodes on
  // this independent seeded cohort. The new cutoff is an additional proof.
  assert.ok(nodes<5200, `expected meaningful additional reduction, got ${nodes}`);
  const board=Board.load({version:1,rules:{rows:3,cols:4,k:3,win:'exact',opening:'center-reply'},
    moves:[6,0,7,4]});
  const expected=literal(board),result=exact(board,{allMoves:true,nodes:300000,time:30000});
  assert.deepEqual({value:result.value,moveValues:result.moveValues,optimalMoves:result.optimalMoves},expected);
});

test('unique future threat prunes only nonblocking replies, with exact support',()=>{
  let seed=281;
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0);
  let total=0;
  const results=[];
  for(const win of ['exact','at-least'])for(const phase of ['early','late']){
    let cases=0,visits=0;
    const counts=[0,0,0];
    for(let i=0;i<70;i++){
      const board=new Board({rows:3,cols:4,k:3,win,blocked:i%5===0?[0,11]:[]});
      const steps=(phase==='early'?2:5)+rng()%3;
      for(let j=0;j<steps&&!board.done;j++){
        const legal=[...board.legalMoves()];
        board.play(legal[rng()%legal.length]);
      }
      if(board.done)continue;
      const before=board.position(),hash=board.hash,expected=literal(board);
      const original=board.immediate;
      board.immediate=function*(player=this.turn,ply=this.ply){
        const values=[...original.call(this,player,ply)];
        if(player!==this.turn&&ply===this.ply+1)counts[Math.min(2,values.length)]++;
        yield* values;
      };
      const result=exact(board,{allMoves:true,nodes:300000,time:30000});
      assert.equal(result.status,'exact');
      assert.deepEqual({value:result.value,moveValues:result.moveValues,optimalMoves:result.optimalMoves},expected);
      assert.equal(result.move,expected.optimalMoves[0]);
      assert.deepEqual(board.position(),before);
      assert.equal(board.hash,hash);
      cases++;visits+=result.nodes;
    }
    results.push(visits);total+=cases;
    console.log(`unique reply ${win} ${phase}: ${cases} independent positions, ${visits} nodes; future zero/single/multiple threats ${counts.join('/')}`);
  }
  assert.equal(total,256);
  // Previous exact solver on identical fixtures: 22134,725,16607,572
  // visits respectively. Enforce the structural saving, not wall clock.
  assert.ok(results[0]<12000 && results[1]<650 && results[2]<9000 && results[3]<500);
});
