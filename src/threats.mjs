import {AXES} from './rules.mjs';

// All target-length windows containing the candidate. Each line is scanned once.
export function bestWindows(board, id, player) {
  const {k, win} = board.rules;
  const [row, col] = board.xy(id);
  const result = [];
  for (const [axis, [dr, dc]] of AXES.entries()) {
    const entries = [];
    const prefix = [[0, 0]];
    let origin = -1;
    for (let offset = 1 - k; offset < k; offset++) {
      const cell = board.id(row + dr * offset, col + dc * offset);
      if (cell < 0) continue;
      if (cell === id) origin = entries.length;
      const value = cell === id ? player : board.get(cell);
      entries.push({cell, value});
      const [stones, blocks] = prefix.at(-1);
      prefix.push([stones + Number(value === player), blocks + Number(value !== player && value !== 0)]);
    }
    let best;
    for (let i = 0; i <= origin && i + k <= entries.length; i++) {
      const j = i + k;
      if (j <= origin || prefix[j][1] !== prefix[i][1]) continue;
      const stones = prefix[j][0] - prefix[i][0];
      // A later equal or weaker window cannot replace the first valid best.
      if (best && stones <= best.stones) continue;
      const start = entries[i].cell;
      const end = entries[j - 1].cell;
      const step = dr * board.rules.cols + dc;
      const [firstRow, firstCol] = board.xy(start);
      const [lastRow, lastCol] = board.xy(end);
      if (win === 'exact' && (
        board.get(board.id(firstRow - dr, firstCol - dc)) === player ||
        board.get(board.id(lastRow + dr, lastCol + dc)) === player
      )) continue;
      best = {axis, start, end, step, stones, i, j};
    }
    if (best) {
      const {i, j, ...window} = best;
      window.holes = entries.slice(i, j).filter(entry => !entry.value).map(entry => entry.cell);
      result.push(window);
    }
  }
  return result;
}

export class ThreatGraph {
  constructor(board, capacity = 32) {
    this.board = board;
    this.capacity = capacity;
    this.nodes = new Map();
  }

  inspect(id) {
    if (this.nodes.has(id)) return this.nodes.get(id);
    const projections = [1, 2].map(player => bestWindows(this.board, id, player));
    if (this.nodes.size < this.capacity) this.nodes.set(id, projections);
    return projections;
  }

  update(id) {
    const [row, col] = this.board.xy(id);
    for (const candidate of this.nodes.keys()) {
      const [r, c] = this.board.xy(candidate);
      const dy = Math.abs(r - row);
      const dx = Math.abs(c - col);
      if (Math.max(dy, dx) <= this.board.rules.k && (!dy || !dx || dy === dx)) {
        this.nodes.delete(candidate);
      }
    }
  }
}
