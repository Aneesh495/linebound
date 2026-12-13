import assert from 'node:assert/strict';
import {Board} from '../src/board.mjs';
import {replay} from '../src/oracle.mjs';
import {PLAN, seeded} from './profiles.mjs';

function equivalent(board) {
  const oracle = replay(board.position());
  const actual = board.lines.map(({start, end, length}) => start + '/' + end + '/' + length).sort();
  const expected = oracle.lines.map(({start, end, length}) => start + '/' + end + '/' + length).sort();
  assert.deepEqual(actual, expected);
  assert.equal(board.winner, oracle.winner);
  assert.equal(board.empty, oracle.empty);
}

export function stress() {
  const {seed, randomGames, randomPlies, sparseMoves} = PLAN.stress;
  const roll = seeded(seed);
  let compared = 0;
  for (let game = 0; game < randomGames; game++) {
    const rows = 1 + roll(27);
    const cols = 1 + roll(29);
    const blocked = [...new Set(Array.from({length: Math.min(5, rows * cols)}, () => roll(rows * cols)))];
    const board = new Board({rows, cols, k: 1 + roll(8), win: game % 2 ? 'exact' : 'at-least', blocked});
    for (let ply = 0; ply < randomPlies && !board.done; ply++) {
      const options = [...board.legalMoves()];
      board.play(options[roll(options.length)]);
      equivalent(board);
      compared++;
      if (board.ply > 1 && roll(7) === 0) {
        board.undo();
        equivalent(board);
        compared++;
      }
    }
  }
  const start = performance.now();
  const board = new Board({rows: 1000, cols: 1000, k: 1000});
  while (board.ply < sparseMoves) {
    const id = roll(board.area);
    if (board.legal(id)) board.play(id);
  }
  equivalent(board);
  const regular = {size: board.area, placements: sparseMoves, tileCount: board.tiles.size,
    maxRun: Math.max(...board.longest), frontier: board.frontier.size, millis: performance.now() - start};
  regular.rssBytes = process.memoryUsage.rss();
  while (board.ply) board.undo();
  assert.equal(board.tiles.size + board.frontier.size + board.stones.size, 0);
  assert.equal(board.hash, 0n);
  assert.equal(board.intervals.slice(1).flat().reduce((sum, axis) => sum + axis.size, 0), 0);
  const denseLine = new Board({rows: 2, cols: 1000, k: 1000});
  for (let col = 0; col < 1000; col++) {
    denseLine.play(col);
    if (col < 999) denseLine.play(1000 + col);
  }
  equivalent(denseLine);
  assert.equal(denseLine.winner, 1);
  return {randomGames, compared, regular, extremeLine: denseLine.lines[0].length};
}
