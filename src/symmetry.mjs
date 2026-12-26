import {openingAllows} from './rules.mjs';

export function checkedSymmetries(rules) {
  const {rows, cols, blocked} = rules;
  const area = rows * cols;
  if (area > 64) return [];
  const transforms = [
    (r, c) => [r, c],
    (r, c) => [rows - 1 - r, c],
    (r, c) => [r, cols - 1 - c],
    (r, c) => [rows - 1 - r, cols - 1 - c],
  ];
  if (rows === cols) {
    transforms.push((r, c) => [c, r], (r, c) => [c, rows - 1 - r],
      (r, c) => [cols - 1 - c, r], (r, c) => [cols - 1 - c, rows - 1 - r]);
  }
  const walls = new Set(blocked);
  return transforms.map(transform => Array.from({length: area}, (_, id) => {
    const [row, col] = transform(Math.floor(id / cols), id % cols);
    return row * cols + col;
  })).filter(mapping => mapping.every((other, id) => walls.has(id) === walls.has(other) &&
    [0, 1].every(ply => openingAllows(rules, ply, id) === openingAllows(rules, ply, other))));
}

export function canonical(board, maps) {
  if (maps.length < 2) return null;
  let best;
  for (const mapping of maps) {
    const transformed = [...board.stones].map(([id, side]) => mapping[id] * 2 + side - 1).sort((a, b) => a - b).join(',');
    if (best === undefined || transformed < best) best = transformed;
  }
  return best;
}

export function describeSymmetry(board) {
  const maps = checkedSymmetries(board.rules);
  if (!maps.length) return {applicable: false, group: null, stabilizer: null, orbit: null, canonical: null};
  // Thin or one-cell rectangles can produce duplicate geometric transforms.
  // Count distinct permutations instead of claiming extra group elements.
  const unique = [...new Map(maps.map(mapping => [mapping.join(','), mapping])).values()];
  const encode = mapping => [...board.stones]
    .map(([id, side]) => mapping[id] * 2 + side - 1).sort((a,b)=>a-b).join(',');
  const identity = encode(Array.from({length:board.area},(_,id)=>id));
  const states = unique.map(encode);
  const orbit = new Set(states).size;
  const stabilizer = states.filter(value=>value===identity).length;
  // Orbit-stabilizer is exact for the rule-preserving permutation subgroup.
  if (orbit * stabilizer !== unique.length) throw new Error('Invalid rule symmetry group');
  return {applicable:true,group:unique.length,stabilizer,orbit,canonical:states.sort()[0]};
}

/** Exact legal-action partition under the colored position stabilizer.
 * It is a diagnostic only; callers must not treat geometric equivalents as
 * independently proved solver outcomes. The legal set itself must be fixed.
 */
export function describeActionOrbits(board) {
  const maps = checkedSymmetries(board.rules);
  if (!maps.length) return {applicable:false,stabilizer:null,legal:null,orbits:null,fixedCounts:null};
  const unique = [...new Map(maps.map(mapping => [mapping.join(','), mapping])).values()];
  const legal = [...board.legalMoves()].sort((a,b)=>a-b);
  const legalSet = new Set(legal);
  const stabilizer = unique.filter(mapping =>
    [...board.stones].every(([id,side]) => board.stones.get(mapping[id]) === side) &&
    legal.every(id => legalSet.has(mapping[id])));
  const unseen = new Set(legal);
  const orbits = [];
  for (const id of legal) {
    if (!unseen.has(id)) continue;
    const orbit = [...new Set(stabilizer.map(mapping => mapping[id]))].sort((a,b)=>a-b);
    for (const member of orbit) unseen.delete(member);
    orbits.push(orbit);
  }
  const fixedCounts = stabilizer.map(mapping => legal.filter(id => mapping[id] === id).length);
  if (unseen.size || fixedCounts.reduce((a,b)=>a+b,0) !== stabilizer.length * orbits.length) {
    throw new Error('Invalid action symmetry partition');
  }
  return {applicable:true,stabilizer:stabilizer.length,legal,orbits,fixedCounts};
}

/** Audit observed colored-board cohorts under the actual rule-preserving
 * symmetry group. A repeated snapshot contributes no new state. A partially
 * observed orbit must not be counted as a fully represented raw orbit.
 * This analyzes stone placements, not move histories or game outcomes.
 */
export function describeCohortOrbits(boards) {
  if (!Array.isArray(boards) || !boards.length || boards.length > 10000) return null;
  const first = boards[0];
  const rulesKey = JSON.stringify(first.rules);
  const maps = checkedSymmetries(first.rules);
  if (!maps.length) return null;
  const unique = [...new Map(maps.map(mapping => [mapping.join(','), mapping])).values()];
  const identity = Array.from({length:first.area}, (_, id)=>id);
  const buckets = new Map();
  let observed = 0;
  for (const board of boards) {
    if (JSON.stringify(board.rules) !== rulesKey) return null;
    const encode = mapping => [...board.stones]
      .map(([id,side])=>mapping[id]*2+side-1).sort((a,b)=>a-b).join(',');
    const actual = encode(identity);
    const transformed = new Set(unique.map(encode));
    const canonical = [...transformed].sort()[0];
    if (unique.length % transformed.size) return null;
    let bucket = buckets.get(canonical);
    if (!bucket) {
      bucket = {orbitSize:transformed.size, observed:new Set()};
      buckets.set(canonical,bucket);
    }
    if (bucket.orbitSize !== transformed.size) return null;
    if (!bucket.observed.has(actual)) {
      observed++;
      bucket.observed.add(actual);
    }
  }
  const orbits = [...buckets.entries()].sort(([a],[b])=>a<b?-1:a>b?1:0)
    .map(([canonical,{orbitSize,observed}])=>({
      canonical, orbitSize, stabilizer:unique.length/orbitSize,
      observed:observed.size, missing:orbitSize-observed.size,
    }));
  const closureSize = orbits.reduce((sum,row)=>sum+row.orbitSize,0);
  return {
    group:unique.length, inputs:boards.length, uniqueObserved:observed,
    duplicates:boards.length-observed, representedOrbits:orbits.length,
    closureSize, missing:closureSize-observed,
    closedUnderSymmetry:closureSize===observed, orbits,
  };
}
