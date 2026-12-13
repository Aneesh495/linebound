import {openingAllows} from './rules.mjs';

export function checkedSymmetries(rules) {
  const {rows, cols, blocked} = rules;
  const area = rows * cols;
  if (area > 64) return [];
  const transforms = [
    (r, c) => [r, c],
    (r, c) => [rows - 1 - r, c],
    (r, c) => [r, cols - 1 - c],
    (r, c) => [rows - 1 - r, cols - 1 - c],
  ];
  if (rows === cols) {
    transforms.push((r, c) => [c, r], (r, c) => [c, rows - 1 - r],
      (r, c) => [cols - 1 - c, r], (r, c) => [cols - 1 - c, rows - 1 - r]);
  }
  const walls = new Set(blocked);
  return transforms.map(transform => Array.from({length: area}, (_, id) => {
    const [row, col] = transform(Math.floor(id / cols), id % cols);
    return row * cols + col;
  })).filter(mapping => mapping.every((other, id) => walls.has(id) === walls.has(other) &&
    [0, 1].every(ply => openingAllows(rules, ply, id) === openingAllows(rules, ply, other))));
}

export function canonical(board, maps) {
  if (maps.length < 2) return null;
  let best;
  for (const mapping of maps) {
    const transformed = [...board.stones].map(([id, side]) => mapping[id] * 2 + side - 1).sort((a, b) => a - b).join(',');
    if (best === undefined || transformed < best) best = transformed;
  }
  return best;
}
