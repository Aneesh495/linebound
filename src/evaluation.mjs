import {AXES} from './rules.mjs';

export function livePotential(board, player, deadline) {
  const {k} = board.rules;
  if (k < 5 || board.longest[player] < board.threatLength) return board.longest[player] ** 2;
  let best = (board.threatLength - 1) ** 2;
  let visited = 0;
  for (const [axis, [dr, dc]] of AXES.entries()) {
    for (const id of board.threatEnds[player][axis]) {
      if (visited++ >= 32 || performance.now() >= deadline) return best;
      const length = board.intervals[player][axis].get(id);
      if (length >= k) continue;
      const [row, col] = board.xy(id);
      if (board.get(board.id(row - dr, col - dc)) === player) continue;
      const need = k - length;
      let before = 0;
      let after = 0;
      while (before < need && board.get(board.id(row - (before + 1) * dr, col - (before + 1) * dc)) === 0) before++;
      while (after < need && board.get(board.id(row + (length + after) * dr, col + (length + after) * dc)) === 0) after++;
      const usable = before + after >= need;
      const openness = Number(before > 0) + Number(after > 0);
      const score = length ** 2 * (usable ? 1 + 0.25 * openness : 0.2);
      best = Math.max(best, score);
    }
  }
  return best;
}
