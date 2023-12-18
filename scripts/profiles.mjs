import {Board} from '../src/board.mjs';

export const PLAN = Object.freeze({
  version: 4,
  tactical: {perCohort: 200, cohorts: ['gap', 'blocked', 'overline', 'fork', 'counterwin', 'last-cell'], seed: 517119},
  arena: {pairs: 2000, seeds: [61813, 126031, 201937], plies: 12, nodes: 20, width: 4, scan: 144, depth: 2, fork: 6, horizonFork: 3},
  stress: {seed: 321761, randomGames: 96, randomPlies: 60, sparseMoves: 16000},
});

export function seeded(seed) {
  let value = seed >>> 0;
  return limit => {
    value ^= value << 13;
    value ^= value >>> 17;
    value ^= value << 5;
    return (value >>> 0) % limit;
  };
}

export function fixtures() {
  const {perCohort, cohorts, seed} = PLAN.tactical;
  const roll = seeded(seed);
  const cases = [];
  for (const cohort of cohorts) {
    for (let index = 0; index < perCohort; index++) {
      const k = [10, 20, 30][index % 3];
      const huge = cohort !== 'last-cell' && index % 50 === 0;
      const rows = huge ? 1000 : cohort !== 'last-cell' && index % 10 === 1 ? 256 : k + 15 + roll(18);
      const cols = huge ? 1000 : cohort !== 'last-cell' && index % 10 === 1 ? 256 : k + 19 + roll(20);
      const rules = {rows, cols, k, win: Math.floor(index / 4) % 2 ? 'at-least' : 'exact', opening: 'free', blocked: []};
      const [dr, dc] = [[0, 1], [1, 0], [1, 1], [1, -1]][index % 4];
      const row = 3 + (dr ? roll(rows - k - 8) : roll(Math.floor(rows / 2) - 4));
      const col = dc === -1 ? k + 3 + roll(cols - k - 8) : 3 + roll(cols - (dc ? k : 2) - 8);
      const id = (r, c) => r * cols + c;
      const along = offset => id(row + dr * offset, col + dc * offset);
      const reserved = new Set(Array.from({length: k + 6}, (_, i) => along(i - 2)));
      const x = [];
      const o = [];
      const hole = 2 + roll(k - 3);
      let expected;
      let claim;
      if (cohort === 'gap' || cohort === 'blocked' || cohort === 'last-cell') {
        expected = cohort === 'blocked' ? 'unknown' : 'immediate';
        for (let offset = 0; offset < k; offset++) if (offset !== hole) x.push(along(offset));
        claim = {version: 1, kind: 'immediate', player: 1, move: along(hole)};
        if (cohort === 'blocked') rules.blocked.push(along(hole), along(-1), along(k));
      } else if (cohort === 'overline') {
        for (let offset = 0; offset <= k; offset++) if (offset !== hole) x.push(along(offset));
        expected = 'unknown';
        rules.win = 'exact';
        rules.blocked.push(along(-1), along(k + 1));
        claim = {version: 1, kind: 'immediate', player: 1, move: along(hole)};
      } else {
        for (let offset = 1; offset < k - 1; offset++) x.push(along(offset));
        expected = cohort === 'fork' ? 'fork' : 'unknown';
        claim = {version: 1, kind: 'fork', player: 1, move: along(k - 1), holes: [along(0), along(k)]};
      }
      if (cohort === 'counterwin') {
        const defenderRow = rows - 2;
        const start = 3;
        const defenderHole = 2 + roll(k - 3);
        for (let step = 0; step < k; step++) {
          const square = id(defenderRow, start + step);
          if (step === defenderHole) reserved.add(square);
          else o.push(square);
        }
        // Balance turn counts without completing or blocking either construction.
        for (let filler = rows - 1; x.length < o.length; filler--) {
          const square = id(filler, cols - 1);
          if (!reserved.has(square) && !o.includes(square)) x.push(square);
        }
      }
      const used = new Set([...x, ...o, ...rules.blocked, ...reserved]);
      for (let cell = rows * cols - 1; o.length < x.length; cell--) {
        const r = Math.floor(cell / cols);
        const c = cell % cols;
        if ((r + c) % 3 || used.has(cell)) continue;
        o.push(cell);
        used.add(cell);
      }
      const moves = x.flatMap((move, ply) => [move, o[ply]]);
      if (cohort === 'last-cell') {
        const placed = new Set(moves);
        for (let cell = 0; cell < rows * cols; cell++) if (cell !== claim.move && !placed.has(cell)) rules.blocked.push(cell);
      }
      const position = {version: 1, rules, moves};
      cases.push({id: cohort + '-' + index, cohort, position, expected, claim, huge});
    }
  }
  return cases;
}

export function arenaStart(pair) {
  const seed = PLAN.arena.seeds[pair % PLAN.arena.seeds.length] + pair * 4073;
  const roll = seeded(seed);
  const k = [10, 20, 30][Math.floor(pair / 16) % 3];
  const rows = 32 + roll(33);
  const cols = 35 + roll(35);
  const rules = {rows, cols, k, win: Math.floor(pair / 8) % 2 ? 'exact' : 'at-least', opening: 'free', blocked: []};
  if (pair % 5 === 0) {
    for (let i = 0; i < 4; i++) {
      const id = roll(rows * cols);
      if (!rules.blocked.includes(id)) rules.blocked.push(id);
    }
  }
  const board = new Board(rules);
  const style = pair % 4;
  if (style === 0) {
    for (let i = 0; i < 8; i++) {
      const row = Math.floor(rows / 2) - 4 + roll(9);
      const col = Math.floor(cols / 2) - 4 + roll(9);
      const id = board.id(row, col);
      if (board.legal(id)) board.play(id);
    }
  } else if (style >= 2) {
    const count = style === 2 ? k - 3 : k - 2;
    for (let i = 0; i < count; i++) {
      const x = board.id(2, i + 3);
      const o = board.id(rows - 2, 2 * i % cols);
      if (!board.legal(x) || !board.legal(o)) break;
      board.play(x);
      board.play(o);
    }
  }
  return board.position();
}
