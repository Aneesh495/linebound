import {Board} from './board.mjs';
import {validateBudget} from './exact.mjs';

const UNKNOWN = 1;
const INFINITY = Number.POSITIVE_INFINITY;

function leaf() { return {proof: UNKNOWN, disproof: UNKNOWN, children: null}; }

function update(node, attacking) {
  const choice = attacking ? 'proof' : 'disproof';
  const sum = attacking ? 'disproof' : 'proof';
  node[choice] = node.children.reduce((best, child) => Math.min(best, child.node[choice]), INFINITY);
  node[sum] = node.children.reduce((total, child) => total + child.node[sum], 0);
}

function extract(node, attacking) {
  if (!node.children) return {end: true};
  if (attacking) {
    const {move, node: child} = node.children.find(entry => entry.node.proof === 0);
    return {move, next: extract(child, false)};
  }
  return {replies: node.children.map(({move, node: child}) => ({move, next: extract(child, true)}))};
}

export function proofTree(board, {nodes = 5000, time = 1000} = {}) {
  validateBudget(nodes, time);
  if (!(board instanceof Board)) throw new TypeError('Expected Board');
  const attacker = board.turn;
  if (board.done) return {status: 'disproved', reason: 'terminal position', nodes: 0};
  if (board.empty > 14) return {status: 'unknown', reason: 'proof tree empty-cell limit', nodes: 0};
  if (nodes === 0 || time === 0) return {status: 'unknown', reason: 'proof tree budget exhausted', nodes: 0};
  const deadline = performance.now() + time;
  const empties = [];
  for (let id = 0; id < board.area; id++) {
    if (id % 256 === 0 && performance.now() >= deadline) {
      return {status: 'unknown', reason: 'proof tree time limit', nodes: 0};
    }
    if (!board.get(id)) empties.push(id);
  }

  let count = 1;
  const root = leaf();
  const stop = Symbol('proof tree budget');
  function visit(node) {
    if (performance.now() >= deadline) throw stop;
    if (board.done) {
      const won = board.winner === attacker;
      node.proof = won ? 0 : INFINITY;
      node.disproof = won ? INFINITY : 0;
      return;
    }
    const attacking = board.turn === attacker;
    if (node.children) {
      const label = attacking ? 'proof' : 'disproof';
      const child = node.children.reduce((first, next) => next.node[label] < first.node[label] ? next : first);
      board.play(child.move);
      try { visit(child.node); }
      finally { board.undo(); }
    } else {
      const moves = empties.filter(id => board.legal(id));
      if (count + moves.length > nodes) throw stop;
      count += moves.length;
      node.children = moves.map(move => ({move, node: leaf()}));
    }
    update(node, attacking);
  }
  try {
    while (root.proof && root.disproof) visit(root);
  } catch (error) {
    if (error !== stop) throw error;
    return {status: 'unknown', reason: 'proof tree budget exhausted', nodes: count};
  }
  if (root.disproof === 0) return {status: 'disproved', reason: 'no forced win in the full tree', nodes: count};
  const tree = extract(root, true);
  const certificate = {version: 1, kind: 'tree', player: attacker, move: tree.move, tree};
  return {status: 'proved', move: tree.move, certificate, nodes: count};
}
