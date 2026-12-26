/** Finite colored-placement inclusion order for fictional board cohorts.
 * This is not a move-history reachability or solver-outcome claim.
 * Missing placements are not implicitly added. Equal ply is only a lower
 * bound on the width of an observed subset.
 */
export function placementOrderProfile(boards) {
  if (!Array.isArray(boards) || boards.length > 128) return null;
  if (!boards.length) return {unique:0, width:0, plyLayerLowerBound:0, antichain:[], chains:[]};
  const key = board => JSON.stringify([...board.stones].sort((a,b)=>a[0]-b[0]));
  const rules = JSON.stringify(boards[0].rules);
  if (boards.some(b => JSON.stringify(b.rules) !== rules)) return null;
  const members = [...new Map(boards.map(b=>[key(b), b])).entries()].sort(([a],[b])=>a<b?-1:a>b?1:0);
  const n = members.length;
  const less = (a,b) => a.stones.size < b.stones.size && [...a.stones].every(([id,side])=>b.stones.get(id)===side);
  const edges = members.map(([,a])=>members.flatMap(([,b],i)=>less(a,b)?[i]:[]));
  const rightToLeft = Array(n).fill(-1);
  function augment(u,seen) {
    for (const v of edges[u]) {
      if (seen.has(v)) continue;
      seen.add(v);
      if (rightToLeft[v] < 0 || augment(rightToLeft[v],seen)) {
        rightToLeft[v] = u;
        return true;
      }
    }
    return false;
  }
  for(let i=0;i<n;i++) augment(i,new Set());
  const next = Array(n).fill(-1);
  rightToLeft.forEach((u,v)=>{if(u>=0)next[u]=v;});
  const chains=[];
  for(let i=0;i<n;i++) if(rightToLeft[i]<0) {
    const chain=[];
    for(let u=i;u>=0;u=next[u])chain.push(u);
    chains.push(chain);
  }
  const leftSeen=new Set(),rightSeen=new Set(),queue=[];
  for(let i=0;i<n;i++) if(next[i]<0)queue.push([false,i]);
  for(let cursor=0;cursor<queue.length;cursor++){
    const [isRight,u]=queue[cursor];
    const set=isRight?rightSeen:leftSeen;
    if(set.has(u))continue;
    set.add(u);
    if(isRight){if(rightToLeft[u]>=0)queue.push([false,rightToLeft[u]]);}
    else for(const v of edges[u]) if(next[u]!==v)queue.push([true,v]);
  }
  const anti=members.flatMap((_,i)=>leftSeen.has(i)&&!rightSeen.has(i)?[i]:[]);
  const hist=new Map();
  for(const [,board] of members)hist.set(board.stones.size,(hist.get(board.stones.size)??0)+1);
  if(anti.length!==chains.length || new Set(chains.flat()).size!==n ||
      anti.some(u=>anti.some(v=>edges[u].includes(v))) ||
      chains.some(chain=>chain.some((v,i)=>i>0&&!edges[chain[i-1]].includes(v)))) {
    throw new Error('Inconsistent finite placement-order witnesses');
  }
  return {unique:n,width:chains.length,plyLayerLowerBound:Math.max(0,...hist.values()),
    antichain:anti.map(i=>members[i][0]),chains:chains.map(chain=>chain.map(i=>members[i][0]))};
}


/** Exact minimum compatible placement groups for at most eight snapshots.
 * Boards are compatible when their shared occupied cells agree in color.
 * Pairwise agreement suffices for a single consistent union placement;
 * no statement about legality, reachability, or game outcomes is made.
 */
export function placementCompatibilityProfile(boards) {
  if (!Array.isArray(boards) || boards.length > 8) return null;
  if (!boards.length) return {minimum:0, groups:[], greedyCount:0};
  const rules = JSON.stringify(boards[0].rules);
  if (boards.some(b => JSON.stringify(b.rules)!==rules)) return null;
  const conflicts = boards.map(a=>boards.map(b=>[...a.stones].some(([id,side])=>b.stones.has(id)&&b.stones.get(id)!==side)));
  const fits = (group,i)=>group.every(j=>!conflicts[i][j]);
  const greedy=[];
  for (let i=0;i<boards.length;i++) {
    const group=greedy.find(g=>fits(g,i));
    if(group)group.push(i);else greedy.push([i]);
  }
  let best=greedy.map(g=>[...g]);
  function visit(i,groups){
    if(groups.length>=best.length)return;
    if(i===boards.length){best=groups.map(g=>[...g]);return;}
    for(const g of groups)if(fits(g,i)){g.push(i);visit(i+1,groups);g.pop();}
    groups.push([i]);visit(i+1,groups);groups.pop();
  }
  visit(0,[]);
  if(best.flat().length!==boards.length||new Set(best.flat()).size!==boards.length||
     best.some(g=>g.some(i=>!fits(g,i))))throw new Error('Invalid placement partition witness');
  const groups=best.map(g=>({members:g,union:[...new Map(g.flatMap(i=>[...boards[i].stones])).entries()].sort((a,b)=>a[0]-b[0])}));
  return {minimum:best.length,groups,greedyCount:greedy.length};
}
