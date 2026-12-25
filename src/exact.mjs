import {Board} from './board.mjs';
import {canonical, checkedSymmetries} from './symmetry.mjs';

const MAX_EMPTY = 16;

export function validateBudget(nodes, time) {
  if (!Number.isSafeInteger(nodes) || nodes < 0 || !Number.isFinite(time) || time < 0) {
    throw new RangeError('Expected a nonnegative integer node budget and finite nonnegative time budget');
  }
}

export function exact(board, {nodes = 300000, time = 3000, allMoves = false} = {}) {
  validateBudget(nodes, time);
  if (typeof allMoves !== 'boolean') throw new TypeError('Expected boolean allMoves');
  if (!(board instanceof Board)) throw new TypeError('Expected Board');
  if (board.done) return {status: 'exact', outcome: board.winner ? 'loss' : 'draw', value: board.winner ? -1 : 0, move: null, nodes: 0, ...(allMoves ? {moveValues: [], optimalMoves: []} : {})};
  if (board.empty > MAX_EMPTY) return {status: 'unknown', reason: 'exact empty-cell limit', nodes: 0};
  if (nodes === 0 || time === 0) return {status: 'unknown', reason: 'exact budget exhausted', nodes: 0};
  const memo = new Map();
  const equivalent = new Map();
  const transforms = checkedSymmetries(board.rules);
  const expired = Symbol('budget');
  const deadline = performance.now() + time;
  let visited = 0;
  const solve = () => {
    if (board.winner) return -1;
    if (!board.empty) return 0;
    const key = board.hash;
    const signature = board.identity();
    const previous = memo.get(key);
    if (previous?.signature === signature) return previous.value;
    const shape = canonical(board, transforms);
    if (shape !== null && equivalent.has(shape)) return equivalent.get(shape);
    if (visited >= nodes || performance.now() >= deadline) throw expired;
    visited++;
    let value = -1;
    for (const move of board.legalMoves()) {
      board.play(move);
      let child;
      try { child = solve(); }
      finally { board.undo(); }
      value = Math.max(value, -child);
      if (value === 1) break;
    }
    memo.set(key, {signature, value});
    if (shape !== null) equivalent.set(shape, value);
    return value;
  };
  function root() {
    let value = -2;
    let move = null;
    const moveValues = [];
    for (const candidate of board.legalMoves()) {
      board.play(candidate);
      let child;
      try { child = solve(); }
      finally { board.undo(); }
      if (allMoves) moveValues.push({move: candidate, value: -child || 0});
      if (-child > value) {
        move = candidate;
        value = -child || 0;
      }
      if (value === 1 && !allMoves) break;
    }
    const support = allMoves ? {moveValues, optimalMoves: moveValues.filter(row => row.value === value).map(row => row.move)} : {};
    return {status: 'exact', outcome: ['loss', 'draw', 'win'][value + 1], value, move, nodes: visited, ...support};
  }
  try { return root(); }
  catch (error) {
    if (error !== expired) throw error;
    return {status: 'unknown', reason: 'exact budget exhausted', nodes: visited};
  }
}
