export function challenge() {
  const rules = {rows: 256, cols: 256, k: 30, win: 'exact', opening: 'free', blocked: [126 * 256 + 124]};
  const moves = [];
  for (let index = 0; index < 30; index++) {
    if (index !== 15) moves.push(128 * 256 + 112 + index, (index % 3 + 132) * 256 + 105 + index * 2);
  }
  return {version: 1, rules, moves};
}
