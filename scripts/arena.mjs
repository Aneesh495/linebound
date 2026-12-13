import assert from 'node:assert/strict';
import {Board} from '../src/board.mjs';
import {AXES} from '../src/rules.mjs';
import {search, rank} from '../src/search.mjs';
import {replay, verifyCertificate} from '../src/oracle.mjs';
import {PLAN, arenaStart} from './profiles.mjs';

function classic(board) {
  const candidates = [...board.frontier.keys()].filter(id => board.legal(id));
  if (!candidates.length) {
    const center = board.id(Math.floor(board.rules.rows / 2), Math.floor(board.rules.cols / 2));
    return board.legal(center) ? center : board.legalMoves().next().value;
  }
  const player = board.turn;
  let best = -Infinity;
  let selected;
  for (const id of candidates) {
    let score = 0;
    const [row, col] = board.xy(id);
    for (const [dr, dc] of AXES) {
      for (const side of [player, 3 - player]) {
        let length = 1;
        for (const direction of [-1, 1]) {
          let offset = direction;
          while (board.get(board.id(row + dr * offset, col + dc * offset)) === side) {
            length++;
            offset += direction;
          }
        }
        const wins = board.rules.win === 'exact' ? length === board.rules.k : length >= board.rules.k;
        score += (wins ? 100000 : Math.min(length, board.rules.k) ** 2) * (side === player ? 1.05 : 1);
      }
    }
    if (score > best || score === best && id < selected) {
      best = score;
      selected = id;
    }
  }
  return selected;
}

export function arenaChoice(board, actor) {
  const {nodes, width, scan, depth, fork, horizonFork} = PLAN.arena;
  if (actor === 'classic') return {move: classic(board), nodes: 0, status: 'heuristic'};
  if (actor === 'greedy') return {move: rank(board, {width: 1, scan})[0]?.id, nodes: 0, status: 'heuristic'};
  return search(board, {nodes, width, scan, depth, fork, horizonFork, time: 2500, allowExact: false, drawProof: false});
}

export function arena(startPair = 0, stopPair = PLAN.arena.pairs) {
  const games = [];
  for (let pair = startPair; pair < stopPair; pair++) {
    const position = arenaStart(pair);
    const baseline = Math.floor(pair / 4) % 2 ? 'classic' : 'greedy';
    for (const engineSide of [1, 2]) {
      const board = Board.load(position);
      const trace = [];
      for (let ply = 0; ply < PLAN.arena.plies && !board.done; ply++) {
        const actor = board.turn === engineSide ? 'linebound' : baseline;
        const before = performance.now();
        const result = arenaChoice(board, actor);
        const millis = performance.now() - before;
        if (result.certificate) verifyCertificate(board.position(), result.certificate);
        trace.push({actor, id: result.move, nodes: result.nodes, millis,
          timedOut: Boolean(result.timedOut), status: result.status, proof: result.certificate ?? null});
        board.play(result.move);
      }
      const terminal = replay(board.position());
      assert.equal(terminal.winner, board.winner);
      games.push({pair, engineSide, baseline, k: board.rules.k, win: board.rules.win, trace,
        outcome: terminal.winner ? terminal.winner === engineSide ? 'win' : 'loss' : terminal.empty ? 'unknown' : 'draw'});
    }
  }
  return games;
}

export function arenaRollup(games) {
  const total = {games: games.length, plies: 0, timeouts: 0, totals: {win: 0, loss: 0, draw: 0, unknown: 0}, strata: {}};
  for (const game of games) {
    const label = game.baseline + '/' + game.k + '/' + game.win;
    const bucket = total.strata[label] ??= {win: 0, loss: 0, draw: 0, unknown: 0};
    bucket[game.outcome]++;
    total.totals[game.outcome]++;
    for (const move of game.trace) {
      total.plies++;
      total.timeouts += Number(move.timedOut);
    }
  }
  return total;
}

export function failurePaths() {
  const position = {version: 1, rules: {rows: 1000, cols: 1000, k: 30}, moves: [0]};
  const board = Board.load(position);
  const timeout = search(board, {time: 0, nodes: 0});
  assert.equal(timeout.status, 'unknown');
  assert.equal(timeout.timedOut, true);
  assert.ok(board.legal(timeout.move));
  const imports = [
    {error: /position/, input: {...position, version: 2}},
    {error: /on ply/, input: {...position, moves: [0, 0]}},
    {error: /on ply/, input: {...position, moves: [1000000]}},
    {error: /blocked/, input: {...position, rules: {...position.rules, blocked: [0, 0]}}},
  ];
  for (const {input, error} of imports) assert.throws(() => Board.load(input), error);
  return {timeout: {status: timeout.status, timedOut: timeout.timedOut, move: timeout.move}, invalidImports: imports.length};
}

export function verifyArena(games) {
  const {pairs, plies, nodes} = PLAN.arena;
  assert.equal(games.length, pairs * 2, 'Arena denominator mismatch');
  for (const [index, game] of games.entries()) {
    const pair = Math.floor(index / 2);
    const engineSide = index % 2 + 1;
    const baseline = Math.floor(pair / 4) % 2 ? 'classic' : 'greedy';
    const position = arenaStart(pair);
    assert.deepEqual([game.pair, game.engineSide, game.baseline, game.k, game.win],
      [pair, engineSide, baseline, position.rules.k, position.rules.win], 'Arena input mismatch');
    const trace = game.trace;
    assert.ok(Array.isArray(trace) && trace.length > 0 && trace.length <= plies, 'Arena trace length mismatch');
    const moves = [...position.moves];
    const sample = pair % 97 === 0 ? Board.load(position) : null;
    for (const step of trace) {
      const side = moves.length % 2 + 1;
      const actor = side === game.engineSide ? 'linebound' : baseline;
      assert.equal(step.actor, actor, 'Arena turn mismatch');
      assert.ok(Number.isFinite(step.millis) && step.millis >= 0, 'Invalid move timing');
      assert.ok(Number.isInteger(step.nodes) && step.nodes >= 0 && step.nodes <= nodes, 'Invalid node count');
      assert.equal(typeof step.timedOut, 'boolean');
      assert.ok((actor === 'linebound' ? ['proved', 'unknown'] : ['heuristic']).includes(step.status), 'Invalid move status');
      assert.equal(Boolean(step.proof), step.status === 'proved', 'Arena proof status mismatch');
      if (step.proof) {
        assert.equal(step.id, step.proof.move, 'Arena proof move mismatch');
        verifyCertificate({...position, moves}, step.proof, {explicit: true});
      }
      if (sample) {
        if (!step.timedOut) {
          const expected = arenaChoice(sample, actor);
          assert.deepEqual([step.id, step.nodes, step.status], [expected.move, expected.nodes, expected.status], 'Arena policy replay mismatch');
        }
        sample.play(step.id);
      }
      moves.push(step.id);
    }
    const {winner, empty} = replay({...position, moves});
    assert.ok(winner || !empty || trace.length === plies, 'Arena ended before terminal or ply limit');
    const outcome = winner ? winner === engineSide ? 'win' : 'loss' : empty ? 'unknown' : 'draw';
    assert.equal(game.outcome, outcome, 'Arena outcome mismatch');
  }
}
