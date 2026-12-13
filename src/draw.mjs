import {AXES} from './rules.mjs';

function* border(board, dr, dc) {
  const {rows, cols} = board.rules;
  if (dr) for (let col = 0; col < cols; col++) yield [0, col];
  if (dc) {
    const col = dc > 0 ? 0 : cols - 1;
    for (let row = dr ? 1 : 0; row < rows; row++) yield [row, col];
  }
}

// Occupying an empty square can only remove this square from the other
// player's viable segments. A player with no segment of k can never win.
export function noViableLine(board, deadline = Infinity) {
  const {rows, cols, k} = board.rules;
  if (k > Math.max(rows, cols)) return true;
  let visited = 0;
  for (const [dr, dc] of AXES) {
    for (const [row, col] of border(board, dr, dc)) {
      let x = 0;
      let o = 0;
      for (let r = row, c = col, id; (id = board.id(r, c)) >= 0; r += dr, c += dc) {
        if ((visited++ & 127) === 0 && performance.now() >= deadline) return null;
        const cell = board.get(id);
        x = cell === 0 || cell === 1 ? x + 1 : 0;
        o = cell === 0 || cell === 2 ? o + 1 : 0;
        if (x === k || o === k) return false;
      }
    }
  }
  return true;
}
