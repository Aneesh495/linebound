import assert from 'node:assert/strict';
import {Board} from '../src/board.mjs';
import {search} from '../src/search.mjs';
import {verifyCertificate} from '../src/oracle.mjs';

function walls(rows, cols, predicate) {
  const result = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (predicate(row, col)) result.push(row * cols + col);
    }
  }
  return result;
}

export function drawGate() {
  const profiles = [
    {rows: 999, cols: 999, k: 1000},
    {rows: 256, cols: 256, k: 30, win: 'exact', opening: 'center',
      blocked: walls(256, 256, (row, col) => row % 29 === 28 || col % 29 === 28)},
  ];
  return profiles.map(rules => {
    const position = {version: 1, moves: [], rules};
    const board = Board.load(position);
    const result = search(board, {time: 2000});
    assert.equal(result.status, 'proved');
    assert.equal(result.outcome, 'draw');
    const verification = verifyCertificate(position, result.certificate);
    board.play(result.move);
    assert.equal(board.done, false);
    return {position, certificate: result.certificate, verification};
  });
}
