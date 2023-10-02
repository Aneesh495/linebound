import assert from 'node:assert/strict';
import {Board} from '../src/board.mjs';
import {proofTree} from '../src/proof-tree.mjs';
import {verifyCertificate} from '../src/oracle.mjs';

export function treeGate() {
  const position = {version: 1, rules: {rows: 3, cols: 3, k: 3}, moves: [0, 1]};
  const board = Board.load(position);
  const result = proofTree(board, {nodes: 30000, time: 5000});
  assert.equal(result.status, 'proved');
  const checked = verifyCertificate(position, result.certificate);
  assert.ok(checked.plies > 3, 'expected a witness beyond the single-fork grammar');
  const challenged = structuredClone(result.certificate);
  challenged.tree.next.replies.pop();
  assert.throws(() => verifyCertificate(position, challenged), /Incomplete proof tree defense/);
  const root = new Board({rows: 3, cols: 3, k: 3});
  const noWin = proofTree(root, {nodes: 100000, time: 5000});
  assert.equal(noWin.status, 'disproved');
  assert.equal(proofTree(root, {nodes: 2}).status, 'unknown');
  assert.deepEqual([root.ply, root.hash], [0, 0n]);
  return {position, result, checked, invalidDefenseRejected: true, classicRoot: noWin.status};
}
