import {AXES, checkedRules, openingAllows, segmentWins} from './rules.mjs';

const SIDE = 32;
const TILE_COLUMNS = 32;
const MASK = (1n << 64n) - 1n;

function stoneKey(id, player) {
  let value = BigInt(id * 2 + player) + 0x9e3779b97f4a7c15n;
  value = ((value ^ (value >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK;
  value = ((value ^ (value >> 27n)) * 0x94d049bb133111ebn) & MASK;
  return value ^ (value >> 31n);
}

export class Board {
  constructor(input) {
    this.rules = checkedRules(input);
    this.area = this.rules.rows * this.rules.cols;
    this.tiles = new Map();
    this.frontier = new Map();
    this.stones = new Map();
    this.closed = new Set(this.rules.blocked);
    this.intervals = [null, AXES.map(() => new Map()), AXES.map(() => new Map())];
    this.longest = [0, 0, 0];
    this.threatLength = Math.floor(this.rules.k / 2);
    this.threatEnds = [null, AXES.map(() => new Set()), AXES.map(() => new Set())];
    this.history = [];
    this.hash = 0n;
    this.lines = [];
    this.winner = 0;
  }

  get ply() { return this.history.length; }
  get turn() { return this.ply % 2 + 1; }
  get empty() { return this.area - this.closed.size - this.ply; }
  get done() { return Boolean(this.winner) || !this.empty; }

  id(row, col) {
    return Number.isInteger(row) && Number.isInteger(col) && row >= 0 && col >= 0 && row < this.rules.rows && col < this.rules.cols
      ? row * this.rules.cols + col : -1;
  }

  xy(id) { return [Math.floor(id / this.rules.cols), id % this.rules.cols]; }

  widthKey(row, col) {
    return Math.floor(row / SIDE) * TILE_COLUMNS + Math.floor(col / SIDE);
  }

  get(id) {
    if (!Number.isInteger(id) || id < 0 || id >= this.area) return -1;
    if (this.closed.has(id)) return 3;
    const [row, col] = this.xy(id);
    return this.tiles.get(this.widthKey(row, col))?.cells[(row % SIDE) * SIDE + col % SIDE] ?? 0;
  }

  write(id, value) {
    const [row, col] = this.xy(id);
    const key = this.widthKey(row, col);
    let tile = this.tiles.get(key);
    if (!tile) {
      tile = {cells: new Uint8Array(SIDE * SIDE), count: 0};
      this.tiles.set(key, tile);
    }
    tile.cells[(row % SIDE) * SIDE + col % SIDE] = value;
    tile.count += value ? 1 : -1;
    if (!tile.count) this.tiles.delete(key);
    if (value) this.stones.set(id, value);
    else this.stones.delete(id);
  }

  legal(id, ply = this.ply) {
    return Number.isInteger(id) && !this.done && this.get(id) === 0 && openingAllows(this.rules, ply, id);
  }

  *legalMoves() {
    if (this.done) return;
    if (this.ply === 0 && this.rules.opening !== 'free') {
      const id = this.id(Math.floor(this.rules.rows / 2), Math.floor(this.rules.cols / 2));
      if (this.legal(id)) yield id;
      return;
    }
    for (let id = 0; id < this.area; id++) if (this.legal(id)) yield id;
  }

  spans(id, player) {
    const [row, col] = this.xy(id);
    return AXES.map(([dr, dc], axis) => {
      const ends = this.intervals[player][axis];
      const step = dr * this.rules.cols + dc;
      const near = this.id(row - dr, col - dc);
      const far = this.id(row + dr, col + dc);
      const before = near === -1 ? 0 : ends.get(near) ?? 0;
      const after = far === -1 ? 0 : ends.get(far) ?? 0;
      return {axis, start: id - before * step, end: id + after * step, length: before + after + 1, near, far};
    });
  }

  winsAt(id, player) {
    return this.get(id) === 0 && this.spans(id, player).some(span => segmentWins(this.rules, span.length));
  }

  neighbors(id, delta) {
    const [row, col] = this.xy(id);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const other = this.id(row + dr, col + dc);
        if (other < 0) continue;
        const count = (this.frontier.get(other) ?? 0) + delta;
        if (count) this.frontier.set(other, count);
        else this.frontier.delete(other);
      }
    }
  }

  setEnd(player, axis, id, length) {
    if (id < 0) return;
    const ends = this.intervals[player][axis];
    const threats = this.threatEnds[player][axis];
    if (length === undefined) ends.delete(id);
    else ends.set(id, length);
    if (this.threatLength > 0 && length >= this.threatLength) threats.add(id);
    else threats.delete(id);
  }

  play(id) {
    if (!this.legal(id)) throw new RangeError('Illegal placement at ' + id + ' on ply ' + this.ply);
    const player = this.turn;
    const spans = this.spans(id, player);
    const previousLongest = this.longest[player];
    const patches = [];
    for (const {axis, start, end, length, near, far} of spans) {
      const ends = this.intervals[player][axis];
      const keys = [...new Set([start, end, near, far])].filter(key => key >= 0);
      patches.push(keys.map(key => [key, ends.get(key)]));
      this.setEnd(player, axis, near);
      this.setEnd(player, axis, far);
      this.setEnd(player, axis, start, length);
      if (start !== end) this.setEnd(player, axis, end, length);
      this.longest[player] = Math.max(this.longest[player], length);
    }
    this.write(id, player);
    this.neighbors(id, 1);
    this.hash ^= stoneKey(id, player);
    this.history.push({id, player, patches, previousLongest});
    this.lines = spans.filter(span => segmentWins(this.rules, span.length));
    this.winner = this.lines.length ? player : 0;
    return this.winner;
  }

  undo() {
    const record = this.history.pop();
    if (!record) throw new RangeError('No placement to undo');
    const {id, player, patches, previousLongest} = record;
    for (const [axis, entries] of patches.entries()) {
      for (const [key, value] of entries) this.setEnd(player, axis, key, value);
    }
    this.write(id, 0);
    this.neighbors(id, -1);
    this.hash ^= stoneKey(id, player);
    this.longest[player] = previousLongest;
    this.lines = [];
    this.winner = 0;
    return id;
  }

  position() {
    return {version: 1, rules: this.rules, moves: this.history.map(record => record.id)};
  }

  identity() {
    return [...this.stones].sort(([first], [second]) => first - second)
      .map(([id, player]) => id.toString(36) + ':' + player).join(',');
  }

  *winningCandidates(player, ply = this.ply) {
    if (this.done) return;
    if (this.rules.k === 1) {
      // At a forced first ply only the center can win. Respect the
      // caller's hypothetical ply: future replies may be unrestricted.
      if (ply === 0 && this.rules.opening !== 'free') {
        yield this.id(Math.floor(this.rules.rows / 2), Math.floor(this.rules.cols / 2));
        return;
      }
      for (let id = 0; id < this.area; id++) yield id;
      return;
    }
    // One side of a completed line contains at least floor(k / 2) stones.
    for (const [axis, [dr, dc]] of AXES.entries()) {
      for (const endpoint of this.threatEnds[player][axis]) {
        const [row, col] = this.xy(endpoint);
        yield this.id(row + dr, col + dc);
        yield this.id(row - dr, col - dc);
      }
    }
  }

  *immediate(player = this.turn, ply = this.ply) {
    const seen = new Set();
    for (const id of this.winningCandidates(player, ply)) {
      if (!seen.has(id) && this.legal(id, ply) && this.winsAt(id, player)) {
        seen.add(id);
        yield id;
      }
    }
  }

  static load(position) {
    if (!position || position.version !== 1 || !Array.isArray(position.moves)) {
      throw new RangeError('Expected a version 1 Linebound position');
    }
    const board = new Board(position.rules);
    if (position.moves.length > board.area - board.closed.size) throw new RangeError('Too many moves');
    for (const id of position.moves) board.play(id);
    return board;
  }
}
