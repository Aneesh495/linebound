export const AXES = [[0, 1], [1, 0], [1, 1], [1, -1]];
export const OPENINGS = ['free', 'center', 'center-reply'];

export function checkedRules(input) {
  const {rows, cols, k, win = 'at-least', opening = 'free', blocked = []} = input;
  for (const [field, value] of Object.entries({rows, cols, k})) {
    if (!Number.isInteger(value) || value < 1 || value > 1000) {
      throw new RangeError(field + ' must be an integer from 1 to 1000');
    }
  }
  if (!['at-least', 'exact'].includes(win) || !OPENINGS.includes(opening)) {
    throw new RangeError('Unsupported win or opening rule');
  }
  if (!Array.isArray(blocked) || blocked.length > rows * cols) throw new RangeError('Invalid blocked cells');
  const seen = new Set();
  for (const id of blocked) {
    if (!Number.isInteger(id) || id < 0 || id >= rows * cols || seen.has(id)) {
      throw new RangeError('Invalid or duplicate blocked cell');
    }
    seen.add(id);
  }
  const center = Math.floor(rows / 2) * cols + Math.floor(cols / 2);
  const centerRow = Math.floor(rows / 2);
  const centerCol = Math.floor(cols / 2);
  const far = id => Math.max(
    Math.abs(Math.floor(id / cols) - centerRow), Math.abs(id % cols - centerCol),
  ) > 1;
  const centralArea = Math.min(rows, centerRow + 2) - Math.max(0, centerRow - 1);
  const centralWidth = Math.min(cols, centerCol + 2) - Math.max(0, centerCol - 1);
  const farCount = rows * cols - centralArea * centralWidth - blocked.filter(far).length;
  if (opening !== 'free' && seen.has(center)) throw new RangeError('Opening center is blocked');
  if (opening === 'center-reply' && !farCount) throw new RangeError('Opening has no legal distant reply');
  return Object.freeze({rows, cols, k, win, opening, blocked: Object.freeze([...seen].sort((a, b) => a - b))});
}

export function openingAllows(rules, ply, id) {
  if (rules.opening === 'free' || ply > 1) return true;
  const row = Math.floor(rules.rows / 2);
  const col = Math.floor(rules.cols / 2);
  if (!ply) return id === row * rules.cols + col;
  return rules.opening === 'center' ||
    Math.max(Math.abs(Math.floor(id / rules.cols) - row), Math.abs(id % rules.cols - col)) > 1;
}

export function segmentWins(rules, length) {
  return rules.win === 'exact' ? length === rules.k : length >= rules.k;
}
