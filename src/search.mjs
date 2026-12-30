import {noViableLine} from './draw.mjs';
import {livePotential} from './evaluation.mjs';
import {exact, validateBudget} from './exact.mjs';
import {ThreatGraph} from './threats.mjs';
import {segmentWins} from './rules.mjs';

const MATE = 100000;
const DEFAULTS = {nodes: 800, time: 700, depth: 3, width: 12, scan: 1800, fork: 24, horizonFork: 3, chains: 0};

function elapsedDeadline(settings) { return performance.now() + settings.time; }

function integerControl(name, value, minimum = 0) {
  if (!Number.isSafeInteger(value) || value < minimum) {
    throw new RangeError(name + ' must be a safe integer >= ' + minimum);
  }
}

function checkDeadline(deadline) {
  if (!(deadline === Infinity || Number.isFinite(deadline))) throw new RangeError('Invalid search deadline');
}

function validateControls(settings) {
  validateBudget(settings.nodes, settings.time);
  integerControl('width', settings.width, 1);
  for (const key of ['scan', 'depth', 'fork', 'horizonFork', 'chains']) integerControl(key, settings[key]);
  integerControl('chainNodes', settings.chainNodes ?? 48);
  if (settings.deadline !== undefined) checkDeadline(settings.deadline);
}

function fallback(board) {
  const center = board.id(Math.floor(board.rules.rows / 2), Math.floor(board.rules.cols / 2));
  return board.legal(center) ? center : board.legalMoves().next().value ?? null;
}

// rank already checked legality (empty cell). Derive the win and fallback
// score from the same four spans, preserving exact-overline semantics.
function rankScore(board, id, player, winScore) {
  let total = 0;
  for (const span of board.spans(id, player)) {
    if (segmentWins(board.rules, span.length)) return winScore;
    if (board.rules.win === 'exact' && span.length > board.rules.k) continue;
    total += span.length * span.length;
  }
  return Math.min(total, MATE / 3);
}

function* activeFrontier(board) {
  const recent = new Set();
  for (const {id} of board.history.slice(-8).reverse()) {
    const [row, col] = board.xy(id);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dy && !dx) continue;
        const next = board.id(row + dy, col + dx);
        if (!recent.has(next) && board.frontier.has(next)) {
          recent.add(next);
          yield next;
        }
      }
    }
  }
  for (const id of board.frontier.keys()) if (!recent.has(id)) yield id;
}

// Keep the worst retained entry at index 0; ties use the original numeric id order.
const compareRank = (a, b) => b.score - a.score || a.id - b.id;
function retainRank(heap, item, limit) {
  if (heap.length < limit) {
    let i = heap.length;
    heap.push(item);
    while (i > 0) {
      const parent = (i - 1) >>> 1;
      if (compareRank(heap[i], heap[parent]) <= 0) break;
      [heap[i], heap[parent]] = [heap[parent], heap[i]];
      i = parent;
    }
  } else if (compareRank(item, heap[0]) < 0) {
    heap[0] = item;
    let i = 0;
    while (i * 2 + 1 < heap.length) {
      let child = i * 2 + 1;
      if (child + 1 < heap.length && compareRank(heap[child + 1], heap[child]) > 0) child++;
      if (compareRank(heap[i], heap[child]) >= 0) break;
      [heap[i], heap[child]] = [heap[child], heap[i]];
      i = child;
    }
  }
}

export function rank(board, {scan = 1800, width = 12, graph = null, attackOnly = false, deadline = Infinity} = {}) {
  integerControl('width', width, 1);
  integerControl('scan', scan);
  checkDeadline(deadline);
  const turn = board.turn;
  const ranked = [];
  const bounded = width * 4 < Math.min(scan, board.frontier.size);
  const row = Math.floor(board.rules.rows / 2);
  const col = Math.floor(board.rules.cols / 2);
  let visited = 0;
  for (const id of activeFrontier(board)) {
    if (visited++ >= scan || performance.now() >= deadline) break;
    if (!board.legal(id)) continue;
    const [y, x] = board.xy(id);
    const own = rankScore(board, id, turn, MATE);
    const other = attackOnly ? 0 :
      rankScore(board, id, 3 - turn, MATE * 0.85);
    const item = {id, score: own * 1.1 + other - (Math.abs(y - row) + Math.abs(x - col)) * 0.0001};
    if (bounded) retainRank(ranked, item, width);
    else ranked.push(item);
  }
  if (!ranked.length) {
    const id = fallback(board);
    return id === null ? [] : [{id, score: 0}];
  }
  ranked.sort(compareRank);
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
  let visited = 0;
  for (const id of board.winningCandidates(player, ply)) {
    if (visited++ >= budget.scan || performance.now() >= budget.deadline) return {first, complete: false};
    if (!first.includes(id) && board.legal(id, ply) && board.winsAt(id, player)) first.push(id);
    if (first.length === budget.limit) return {first, complete: false};
  }
  return {first, complete: true};
}

export function tactics(board, options = {}) {
  const settings = {...DEFAULTS, ...options};
  validateControls(settings);
  const deadline = settings.deadline ?? elapsedDeadline(settings);
  const attacker = board.turn;
  const inspect = (player, ply, limit) => probeImmediate(board, player, ply, {...settings, deadline, limit});
  let branches = settings.chainNodes ?? 48;

  function visit(remaining) {
    // At most three preexisting runs can be joined by the two placements.
    if (board.longest[attacker] * 3 + 2 < board.rules.k) return null;
    const immediate = inspect(attacker, board.ply, 1).first[0];
    if (immediate !== undefined) {
      return {version: 1, kind: 'immediate', player: attacker, move: immediate};
    }
    // Zero is a valid fork budget. Immediate proofs remain available, but
    // ranking with width zero would incorrectly reject this caller option.
    if (settings.fork === 0) return null;
    const ranked = rank(board, {scan: settings.scan, width: settings.fork, deadline, attackOnly: true});
    for (const {id} of ranked) {
      if (performance.now() >= deadline) break;
      board.play(id);
      try {
        if (board.winner) return {version: 1, kind: 'immediate', player: attacker, move: id};
        if (!board.empty) continue;
        const holes = inspect(attacker, board.ply + 1, 2).first;
        if (!holes.length || holes.length === 1 && (!remaining || branches <= 0 || !board.legal(holes[0]))) continue;
        const defense = inspect(board.turn, board.ply, 1);
        if (!defense.complete || defense.first.length) continue;
        if (holes.length === 2) return {version: 1, kind: 'fork', player: attacker, move: id, holes};

        // All replies away from the hole concede an immediate win there.
        // Only the reply on the hole needs another proof.
        const [hole] = holes;
        branches--;
        board.play(hole);
        let next;
        try {
          if (!board.done) next = visit(remaining - 1);
        } finally {
          board.undo();
        }
        if (next) return {version: 1, kind: 'chain', player: attacker, move: id, hole, next};
      } finally {
        board.undo();
      }
    }
    return null;
  }

  return visit(Math.max(0, Math.min(3, settings.chains)));
}

export function search(board, options = {}) {
  const settings = {...DEFAULTS, ...options};
  validateControls(settings);
  const deadline = Math.min(elapsedDeadline(settings), settings.deadline ?? Infinity);
  if (board.done) return {status: 'exact', outcome: board.winner ? 'loss' : 'draw', move: null, nodes: 0};
  const timedOut = nodes => ({status: 'unknown', move: fallback(board), score: null,
    depth: 0, nodes, timedOut: true});
  if (performance.now() >= deadline) return timedOut(0);
  if (board.empty <= 16 && settings.allowExact !== false) {
    const result = exact(board, {...settings, deadline});
    if (result.status === 'exact') return result;
    if (performance.now() >= deadline) return timedOut(result.nodes);
  }
  const drawDeadline = Math.min(deadline, performance.now() + Math.max(0, settings.time / 4));
  const proof = settings.drawProof !== false && noViableLine(board, drawDeadline);
  if (proof) {
    const move = fallback(board);
    return {status: 'proved', outcome: 'draw', move, nodes: 0,
      certificate: {version: 1, kind: 'no-segment', player: board.turn, move}};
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
      const active = board.turn;
      if (inspect(active, board.ply).first.length) return MATE - 10;
      if (settings.horizonFork && settings.fork && board.rules.k >= 5 && board.longest[active] >= board.rules.k - 2 &&
          tactics(board, {...settings, deadline, fork: Math.min(settings.fork, settings.horizonFork), chains: 0})) {
        return MATE - 30;
      }
      const attacking = livePotential(board, board.turn, deadline);
      const defending = livePotential(board, 3 - board.turn, deadline);
      const score = (attacking - defending) / Math.sqrt(board.rules.k);
      return Math.max(-MATE / 4, Math.min(MATE / 4, score));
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
