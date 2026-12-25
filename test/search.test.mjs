import test from 'node:test';
import assert from 'node:assert/strict';
import {Board} from '../src/board.mjs';
import {exact} from '../src/exact.mjs';
import {proofTree} from '../src/proof-tree.mjs';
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

test('a bounded tactical probe reaches an old split line beyond a busy frontier', () => {
  const board = make({rows: 256, cols: 256, k: 30, win: 'exact'});
  const hole = board.id(200, 215);
  for (let i = 0; i < 29; i++) {
    board.play(board.id(200, 200 + i + Number(i >= 15)));
    board.play(board.id(60, 2 * i + 3));
  }
  for (let i = 0; i < 10; i++) {
    board.play(board.id(80, 3 * i));
    board.play(board.id(100, 3 * i));
  }
  const position = board.position();
  assert.ok(board.frontier.size > 144);
  const result = search(board, {scan: 12, time: 1000});
  assert.equal(result.move, hole);
  assert.equal(verifyCertificate(position, result.certificate).lines[0].length, 30);
  board.play(hole);
  assert.equal(board.winner, 1);
  board.undo();
  assert.deepEqual([...board.immediate()], [hole]);
  assert.deepEqual(board.position(), position);
});

test('blocked geometry proves a draw while the replay remains playable', async () => {
  const {drawGate} = await import('../scripts/draw-gate.mjs');
  for (const {verification} of drawGate()) assert.equal(verification.outcome, 'draw');
});

test('the draw verifier considers all four axes and rejects even one viable line', () => {
  const width = 10;
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const corridor = new Set(Array.from({length: 6}, (_, i) => (2 + dr * i) * width + 6 + dc * i - Number(dc > 0) * 4));
    const blocked = Array.from({length: 100}, (_, i) => i).filter(id => !corridor.has(id));
    const board = make({rows: 10, cols: width, k: 6, blocked});
    const cert = {version: 1, kind: 'no-segment', player: 1, move: [...corridor][0]};
    assert.throws(() => verifyCertificate(board.position(), cert), /Draw still has a viable segment/);
  }
});

test('blocking an open end reduces long-run potential even before an immediate threat', async () => {
  const {livePotential} = await import('../src/evaluation.mjs');
  const board = make({rows: 32, cols: 32, k: 10});
  for (let i = 0; i < 7; i++) {
    board.play(board.id(5, 8 + i));
    board.play(board.id(26, 2 * i));
  }
  board.play(board.id(24, 24));
  assert.equal(board.turn, 2);
  const before = livePotential(board, 1, Infinity);
  board.play(board.id(5, 7));
  assert.equal(board.longest[1], 7);
  assert.ok(livePotential(board, 1, Infinity) < before);
});

test('nonfinite or negative search budgets fail before reading or mutating the board', () => {
  const board = make({rows: 3, cols: 3, k: 3});
  const before = board.position();
  for (const solve of [exact, search, tactics, proofTree]) {
    for (const options of [
      {nodes: NaN}, {nodes: Infinity}, {nodes: -1}, {nodes: 1.5}, {nodes: '10'},
      {time: NaN}, {time: Infinity}, {time: -1}, {time: '10'},
    ]) {
      assert.throws(() => solve(board, options), RangeError);
      assert.deepEqual(board.position(), before);
    }
    if (solve !== tactics) assert.equal(solve(board, {nodes: 0, time: 0}).status, 'unknown');
  }
});

test('proof tree zero-node budget reports no visits and preserves board', () => {
  const board = make({rows: 3, cols: 3, k: 3}, [0, 3, 1, 4]);
  const before = board.position();
  const result = proofTree(board, {nodes: 0, time: 1000});
  assert.equal(result.status, 'unknown');
  assert.equal(result.nodes, 0);
  assert.deepEqual(board.position(), before);
  const positive = proofTree(board, {nodes: 1000, time: 1000});
  assert.equal(positive.status, 'proved');
  verifyCertificate(board.position(), positive.certificate);
  assert.deepEqual(board.position(), before);
});

test('zero exact budget on a nonterminal immediate-win position never reports a solved search', () => {
  const board = make({rows: 3, cols: 3, k: 3}, [0, 3, 1, 4]);
  const before = board.position();
  for (const budget of [{nodes: 0, time: 1000}, {nodes: 1000, time: 0}]) {
    const result = exact(board, budget);
    assert.equal(result.status, 'unknown');
    assert.equal(result.nodes, 0);
    assert.deepEqual(board.position(), before);
  }
  const positive = exact(board, {nodes: 1000, time: 1000});
  assert.equal(positive.outcome, 'win');
  assert.equal(positive.move, 2);
  board.play(2);
  assert.equal(exact(board, {nodes: 0, time: 0}).outcome, 'loss');
});
