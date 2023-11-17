import assert from 'node:assert/strict';
import {Board} from '../src/board.mjs';
import {tactics} from '../src/search.mjs';
import {verifyCertificate} from '../src/oracle.mjs';

export function chainCase(k, size, orientation = 0) {
  const coords = [
    (r, c) => [r, c],
    (r, c) => [c, r],
    (r, c) => [r, size - 1 - c],
    (r, c) => [size - 1 - c, r],
  ][orientation];
  const id = (row, col) => {
    const [r, c] = coords(row, col);
    return r * size + c;
  };
  const r = 5;
  const c = k + 4;
  const blocked = [id(r, c - k + 1)];
  const x = [];
  for (let i = 1; i <= k - 2; i++) x.push(id(r, c - i));
  for (let i = 1; i <= k - 3; i++) x.push(id(r + i, c));
  const o = [];
  for (let i = 0; i < x.length; i++) o.push(id(size - 1 - i % 4, 2 * Math.floor(i / 4)));
  return {version: 1, rules: {rows: size, cols: size, k, win: 'exact', blocked},
    moves: x.flatMap((move, i) => [move, o[i]])};
}

export function chainGate() {
  return [10, 20, 30].flatMap(k => [0, 1, 2, 3].map(orientation => {
    const size = k === 30 && orientation === 0 ? 1000 : k + 12;
    const position = chainCase(k, size, orientation);
    const board = Board.load(position);
    assert.equal(tactics(board, {scan: 5000, fork: 32, time: 5000}), null);
    const proof = tactics(board, {scan: 5000, fork: 32, chains: 2, time: 5000});
    assert.equal(proof?.kind, 'chain', 'missing chain at ' + k + ' / ' + orientation);
    const checked = verifyCertificate(position, proof, {explicit: true});
    assert.ok(checked.plies >= 5);
    return {position, proof, checked};
  }));
}
