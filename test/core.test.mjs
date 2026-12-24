import test from 'node:test';
import assert from 'node:assert/strict';
import {Board} from '../src/board.mjs';
import {replay} from '../src/oracle.mjs';

test('classic win, rollback, and illegal continuation', () => {
  const board = Board.load({version: 1, rules: {rows: 3, cols: 3, k: 3}, moves: [0, 3, 1, 4]});
  const before = [board.identity(), board.hash, [...board.longest]];
  assert.equal(board.play(2), 1);
  assert.equal(replay(board.position()).winner, 1);
  assert.throws(() => board.play(8));
  assert.equal(board.undo(), 2);
  assert.deepEqual([board.identity(), board.hash, board.longest], before);
});

test('joins both ends and finds diagonal and horizontal wins', () => {
  const board = Board.load({version: 1, rules: {rows: 6, cols: 6, k: 3}, moves: [12, 0, 14, 5, 6, 30, 20, 35, 13]});
  assert.equal(board.lines.length, 2);
  assert.equal(replay(board.position()).lines.length, 2);
});

test('blocked center, short reply, and out of range ids stay illegal', () => {
  assert.throws(() => new Board({rows: 5, cols: 5, k: 3, opening: 'center', blocked: [12]}));
  const board = new Board({rows: 5, cols: 5, k: 3, opening: 'center-reply'});
  assert.deepEqual([...board.legalMoves()], [12]);
  board.play(12);
  assert.throws(() => board.play(7));
  board.play(4);
  assert.throws(() => board.play(25));
  assert.throws(() => board.play(3.5));
});

test('row boundaries and exact overrun', () => {
  const board = Board.load({version: 1, rules: {rows: 5, cols: 6, k: 3, win: 'exact'}, moves: [0, 6, 1, 8, 3, 10, 2, 25]});
  assert.equal(board.winner, 0);
  assert.equal(board.longest[1], 4);
  assert.equal(replay(board.position()).winner, 0);
  assert.equal(board.winsAt(5, 1), false);
  assert.equal(board.winsAt(4, 1), false);
  const narrow = Board.load({version: 1, rules: {rows: 4, cols: 1, k: 2}, moves: [1, 3, 0]});
  assert.equal(narrow.lines.length, 1);
});

test('nonintegral and nonfinite coordinates cannot alias playable cells', () => {
  const board = new Board({rows: 3, cols: 3, k: 3});
  for (const id of [NaN, Infinity, -Infinity, 0.5, '0', null]) {
    assert.equal(board.get(id), -1);
    assert.equal(board.legal(id), false);
    assert.equal(board.winsAt(id, 1), false);
  }
  for (const coord of [NaN, 0.5, '1', Infinity]) {
    assert.equal(board.id(coord, 1), -1);
    assert.equal(board.id(1, coord), -1);
  }
  assert.equal(board.id(1, 1), 4);
  assert.equal(board.get(4), 0);
});
