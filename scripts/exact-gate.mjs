import assert from 'node:assert/strict';
import {Board} from '../src/board.mjs';
import {exact} from '../src/exact.mjs';
import {replay} from '../src/oracle.mjs';

const masks = [7, 56, 448, 73, 146, 292, 273, 84];

export function exactGate() {
  const map = new Map();
  function reference(x, o, side) {
    const key = x + 512 * o;
    if (map.has(key)) return map.get(key);
    let value = -1;
    const moves = new Map();
    if (masks.some(mask => ((side === 1 ? o : x) & mask) === mask)) value = -1;
    else if ((x | o) === 511) value = 0;
    else {
      for (let id = 0; id < 9; id++) {
        const bit = 1 << id;
        if ((x | o) & bit) continue;
        const candidate = -reference(side === 1 ? x | bit : x, side === 2 ? o | bit : o, 3 - side).value || 0;
        moves.set(id, candidate);
        value = Math.max(value, candidate);
      }
    }
    const result = {value, moves};
    map.set(key, result);
    return result;
  }
  assert.equal(reference(0, 0, 1).value, 0);
  const board = new Board({rows: 3, cols: 3, k: 3});
  const checked = new Set();
  const policyChecked = {X: 0, O: 0};
  function compare(x, o) {
    const key = x + 512 * o;
    if (checked.has(key)) return;
    checked.add(key);
    const expected = map.get(key);
    const result = exact(board, {nodes: 300000, time: 30000, allMoves: true});
    assert.equal(result.value, expected.value);
    if (expected.moves.size) {
      assert.equal(expected.moves.get(result.move), expected.value);
      assert.deepEqual(result.moveValues, [...expected.moves].map(([move,value]) => ({move,value})));
      assert.deepEqual(result.optimalMoves, [...expected.moves].filter(([,v]) => v === expected.value).map(([move]) => move));
      if (expected.value >= 0) policyChecked[board.turn === 1 ? 'X' : 'O']++;
    }
    const terminal = replay(board.position());
    assert.equal(board.winner, terminal.winner);
    assert.equal(board.done, expected.moves.size === 0);
    for (const id of board.legalMoves()) {
      const side = board.turn;
      board.play(id);
      compare(side === 1 ? x | 1 << id : x, side === 2 ? o | 1 << id : o);
      board.undo();
    }
  }
  compare(0, 0);
  assert.equal(checked.size, map.size);
  assert.equal(map.size, 5478);

  const profiles = [
    {rows: 1, cols: 4, k: 1},
    {rows: 2, cols: 3, k: 5},
    {rows: 2, cols: 4, k: 2, win: 'exact', blocked: [0]},
    {rows: 3, cols: 3, k: 3, blocked: [0, 8], opening: 'center'},
    {rows: 2, cols: 5, k: 3, win: 'exact', opening: 'center-reply'},
    {rows: 3, cols: 3, k: 2, blocked: [0, 1, 2, 3, 4, 5, 6, 7, 8]},
  ];
  const small = profiles.map(rules => {
    const position = {version: 1, rules, moves: []};
    const value = independentSmall(position);
    assert.equal(exact(Board.load(position)).value, value);
    return {rules, value};
  });
  return {positions: checked.size, root: 'draw', policyChecked, small};
}

function independentSmall(position) {
  const oracle = replay(position);
  if (oracle.winner) return -1;
  if (!oracle.empty) return 0;
  let best = -1;
  for (let id = 0; id < oracle.area; id++) {
    if (!oracle.legal(id, position.moves.length)) continue;
    const value = -independentSmall({...position, moves: [...position.moves, id]}) || 0;
    best = Math.max(best, value);
    if (best === 1) return best;
  }
  return best;
}
