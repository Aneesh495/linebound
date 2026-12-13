import {exact} from './exact.mjs';
import {ThreatGraph} from './threats.mjs';

const MATE = 100000;
const DEFAULTS = {nodes: 800, time: 700, depth: 3, width: 12, scan: 1800, fork: 24};

function elapsedDeadline(settings) { return performance.now() + settings.time; }

function fallback(board) {
  const center = board.id(Math.floor(board.rules.rows / 2), Math.floor(board.rules.cols / 2));
  return board.legal(center) ? center : board.legalMoves().next().value ?? null;
}

function spansScore(board, id, player) {
  let total = 0;
  for (const span of board.spans(id, player)) {
    if (board.rules.win === 'exact' && span.length > board.rules.k) continue;
    total += span.length * span.length;
  }
  return Math.min(total, MATE / 3);
}

export function rank(board, {scan = 1800, width = 12, graph = null, deadline = Infinity} = {}) {
  const turn = board.turn;
  const ranked = [];
  const row = Math.floor(board.rules.rows / 2);
  const col = Math.floor(board.rules.cols / 2);
  let visited = 0;
  for (const id of board.frontier.keys()) {
    if (visited++ >= scan || performance.now() >= deadline) break;
    if (!board.legal(id)) continue;
    const [y, x] = board.xy(id);
    const own = board.winsAt(id, turn) ? MATE : spansScore(board, id, turn);
    const other = board.winsAt(id, 3 - turn) ? MATE * 0.85 : spansScore(board, id, 3 - turn);
    ranked.push({id, score: own * 1.1 + other - (Math.abs(y - row) + Math.abs(x - col)) * 0.0001});
  }
  if (!ranked.length) {
    const id = fallback(board);
    return id === null ? [] : [{id, score: 0}];
  }
  ranked.sort((a, b) => b.score - a.score || a.id - b.id);
  const short = ranked.slice(0, width);
  if (graph && board.rules.k <= Math.max(board.rules.rows, board.rules.cols)) {
    for (const candidate of short) {
      if (performance.now() >= deadline) break;
      const [x, o] = graph.inspect(candidate.id);
      for (const window of [...x, ...o]) candidate.score += window.stones ** 2 / Math.sqrt(board.rules.k);
    }
    short.sort((a, b) => b.score - a.score || a.id - b.id);
  }
  return short;
}

function probeImmediate(board, player, ply, budget) {
  const first = [];
  if (board.done) return {first, complete: true};
  if (board.rules.k === 1) {
    let visited = 0;
    for (let id = 0; id < board.area; id++) {
      if (visited++ >= budget.scan || performance.now() >= budget.deadline) return {first, complete: false};
      if (board.legal(id, ply)) first.push(id);
      if (first.length === budget.limit) return {first, complete: false};
    }
    return {first, complete: true};
  }
  let visited = 0;
  for (const id of board.frontier.keys()) {
    if (visited++ >= budget.scan || performance.now() >= budget.deadline) return {first, complete: false};
    if (board.legal(id, ply) && board.winsAt(id, player)) first.push(id);
    if (first.length === budget.limit) return {first, complete: false};
  }
  return {first, complete: true};
}

export function tactics(board, options = {}) {
  const settings = {...DEFAULTS, ...options};
  const deadline = settings.deadline ?? elapsedDeadline(settings);
  const attacker = board.turn;
  const inspect = (player, ply, limit) => probeImmediate(board, player, ply, {...settings, deadline, limit});
  const immediate = inspect(attacker, board.ply, 1).first[0];
  if (immediate !== undefined) {
    return {version: 1, kind: 'immediate', player: attacker, move: immediate};
  }

  // A fork is an OR placement followed by an AND over the defender's legal moves.
  // Two distinct continuations cover ordinary replies. A counterwin refutes this proof.
  const ranked = rank(board, {scan: settings.scan, width: settings.fork, deadline});
  for (const {id} of ranked) {
    if (performance.now() >= deadline) break;
    board.play(id);
    try {
      if (board.winner) return {version: 1, kind: 'immediate', player: attacker, move: id};
      if (!board.empty) continue;
      const holes = inspect(attacker, board.ply + 1, 2).first;
      if (holes.length < 2) continue;
      const defense = inspect(board.turn, board.ply, 1);
      if (defense.complete && !defense.first.length) {
        return {version: 1, kind: 'fork', player: attacker, move: id, holes};
      }
    } finally { board.undo(); }
  }
  return null;
}

export function search(board, options = {}) {
  const settings = {...DEFAULTS, ...options};
  const deadline = elapsedDeadline(settings);
  if (board.done) return {status: 'exact', outcome: board.winner ? 'loss' : 'draw', move: null, nodes: 0};
  if (board.empty <= 16 && settings.allowExact !== false) {
    const result = exact(board, settings);
    if (result.status === 'exact') return result;
  }
  const certificate = settings.fork ? tactics(board, {...settings, deadline}) : null;
  if (certificate) return {status: 'proved', outcome: 'win', move: certificate.move, certificate, nodes: 0};

  const inspect = (player, ply) => probeImmediate(board, player, ply, {...settings, deadline, limit: 1});
  const own = inspect(board.turn, board.ply).first[0];
  if (own !== undefined) {
    const witness = {version: 1, kind: 'immediate', player: board.turn, move: own};
    return {status: 'proved', outcome: 'win', move: own, certificate: witness, nodes: 0};
  }
  const opponent = inspect(3 - board.turn, board.ply + 1).first[0];
  if (opponent !== undefined && board.legal(opponent)) {
    return {status: 'unknown', move: opponent, score: null, depth: 0, nodes: 0, timedOut: false,
      reason: 'block an immediate threat'};
  }
  const graph = new ThreatGraph(board);
  const candidates = rank(board, {scan: settings.scan, width: settings.width, graph, deadline});
  let best = candidates[0]?.id ?? fallback(board);
  let score = null;
  let completed = 0;
  let nodes = 0;
  const stop = Symbol('search budget');
  function evaluate(depth, alpha, beta) {
    if (nodes >= settings.nodes || performance.now() >= deadline) throw stop;
    nodes++;
    if (board.winner) return -MATE - depth;
    if (!board.empty) return 0;
    if (!depth) {
      const attacking = board.longest[board.turn];
      const defending = board.longest[3 - board.turn];
      return (attacking ** 2 - defending ** 2) / Math.sqrt(board.rules.k);
    }
    let value = -Infinity;
    for (const {id} of rank(board, {scan: settings.scan, width: settings.width, deadline})) {
      board.play(id);
      let child;
      try { child = -evaluate(depth - 1, -beta, -alpha); }
      finally { board.undo(); }
      value = Math.max(value, child);
      alpha = Math.max(alpha, value);
      if (alpha >= beta) break;
    }
    return value;
  }
  for (let depth = 1; depth <= settings.depth; depth++) {
    let current = -Infinity;
    let selected = best;
    const ordered = [...candidates].sort((a, b) => Number(b.id === best) - Number(a.id === best));
    try {
      for (const {id} of ordered) {
        board.play(id);
        let child;
        try { child = -evaluate(depth - 1, -Infinity, -current); }
        finally { board.undo(); }
        if (child > current) { selected = id; current = child; }
      }
    } catch (error) {
      if (error !== stop) throw error;
      break;
    }
    best = selected;
    score = current;
    completed = depth;
  }
  return {status: 'unknown', move: best, score, depth: completed, nodes, timedOut: performance.now() >= deadline};
}
