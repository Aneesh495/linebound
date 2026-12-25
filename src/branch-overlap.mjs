import {Board} from './board.mjs';

// Exact root-action reachability, not a minimax equivalence claim. Since rule
// and ply are fixed within a layer, identical occupancy has identical futures.
export function branchOverlap(input, depth) {
  if(!Number.isInteger(depth)||depth<1||depth>5||input.area>16) {
    throw new RangeError('Branch overlap requires area <= 16 and depth 1..5');
  }
  const position=input.position();
  const moves=[...input.legalMoves()];
  let layer=new Map([[input.identity(),{history:position.moves,mask:0}]]);
  const layers=[];
  for(let d=1;d<=depth;d++) {
    const next=new Map();
    for(const entry of layer.values()) {
      const board=Board.load({version:1,rules:position.rules,moves:entry.history});
      for(const move of board.legalMoves()) {
        board.play(move);
        const key=board.identity(), previous=next.get(key);
        const mask=d===1?1<<move:entry.mask;
        if(previous) previous.mask|=mask;
        else next.set(key,{history:[...entry.history,move],mask});
        board.undo();
      }
    }
    const roots=moves.map(move=>({move,positions:0,exclusive:0}));
    let shared=0,maxSupport=0;
    for(const {mask} of next.values()) {
      const support=roots.filter(r=>mask&(1<<r.move));
      shared+=Number(support.length>1);
      maxSupport=Math.max(maxSupport,support.length);
      for(const r of support){r.positions++;if(support.length===1)r.exclusive++;}
    }
    layers.push({depth:d,positions:next.size,shared,maxSupport,roots});
    layer=next;
  }
  return {version:1,layers};
}
