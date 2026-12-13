import test from 'node:test';
import assert from 'node:assert/strict';
import {Board} from '../src/board.mjs';
import {exact} from '../src/exact.mjs';
import {search, tactics} from '../src/search.mjs';
import {ThreatGraph, bestWindows} from '../src/threats.mjs';
import {verifyCertificate} from '../src/oracle.mjs';

const make = (rules, moves = []) => Board.load({version: 1, rules, moves});

test('complete minimax draws classic and restores input on interruption', () => {
  const board = make({rows: 3, cols: 3, k: 3});
  assert.equal(exact(board).outcome, 'draw');
  assert.equal(exact(board, {nodes: 1}).status, 'unknown');
  assert.equal(board.ply, 0);
  assert.equal(board.hash, 0n);
});

test('long separated runs yield a certified gap placement', () => {
  const moves = [];
  for (let col = 0; col < 20; col++) {
    if (col !== 10) moves.push(100 + col, 900 + col * 2);
  }
  const board = make({rows: 100, cols: 100, k: 20, win: 'exact'}, moves);
  const result = search(board);
  assert.equal(result.status, 'proved');
  assert.equal(result.move, 110);
  assert.equal(verifyCertificate(board.position(), result.certificate).plies, 1);
});

test('fork accounts for all legal replies including remote ones', () => {
  const rules = {rows: 9, cols: 9, k: 4};
  const board = make(rules, [12, 72, 13, 73]);
  const cert = tactics(board);
  assert.equal(cert.kind, 'fork');
  assert.equal(verifyCertificate(board.position(), cert, {explicit: true}).covered, 76);
  const remote = make(rules, [12, 72, 13, 73, 55, 74]);
  assert.throws(() => verifyCertificate(remote.position(), cert), /Defender wins/);
});

test('cache invalidation includes endpoints and holes', () => {
  const board = make({rows: 7, cols: 8, k: 5, win: 'exact'}, [8, 20, 10, 50]);
  const graph = new ThreatGraph(board);
  const before = graph.inspect(11);
  board.play(9);
  graph.update(9);
  assert.notDeepEqual(graph.inspect(11), before);
  assert.deepEqual(graph.inspect(11)[0], bestWindows(board, 11, 1));
});

test('budgeted evaluation never becomes a proof without a witness', () => {
  const board = make({rows: 1000, cols: 1000, k: 30});
  const result = search(board, {nodes: 0, time: 0});
  assert.equal(result.status, 'unknown');
  assert.equal(board.legal(result.move), true);
  assert.equal(board.ply, 0);
});

test('canonical reflections preserve exact rules, obstacles, and opening roles', async () => {
  const {canonical, checkedSymmetries} = await import('../src/symmetry.mjs');
  const rules = {rows: 3, cols: 5, k: 3, win: 'exact', blocked: [0, 4], opening: 'center'};
  const first = make(rules, [7, 6, 12]);
  const second = make(rules, [7, 8, 12]);
  const maps = checkedSymmetries(first.rules);
  assert.equal(maps.length, 2);
  assert.equal(canonical(first, maps), canonical(second, maps));
  const even = make({rows: 4, cols: 6, k: 3, opening: 'center-reply'});
  assert.equal(checkedSymmetries(even.rules).length, 1);
});

test('proof-number search emits a five-ply witness with complete defenses', async () => {
  const {treeGate} = await import('../scripts/tree-gate.mjs');
  assert.equal(treeGate().checked.plies, 5);
});

test('a one-ply budget still blocks a visible remote immediate win', () => {
  const rules = {rows: 100, cols: 100, k: 10, win: 'exact'};
  const moves = [];
  for (let i = 0; i < 10; i++) {
    if (i !== 4) moves.push(200 + i * 3, 9040 + i);
  }
  const board = make(rules, moves);
  const result = search(board, {width: 1, nodes: 1, depth: 1});
  assert.equal(result.move, 9044);
  assert.equal(result.status, 'unknown');
});
