// Uses a flat board and maximal-run scans, independent of the engine indexes.
export function replay(input) {
  const rules = input?.rules;
  if (input?.version !== 1 || !rules || !Array.isArray(input.moves)) throw new Error('Invalid position format');
  const {rows, cols, k, win = 'at-least', opening = 'free', blocked = []} = rules;
  if (![rows, cols, k].every(n => Number.isInteger(n) && n >= 1 && n <= 1000) ||
      !['free', 'center', 'center-reply'].includes(opening) ||
      !['at-least', 'exact'].includes(win) || !Array.isArray(blocked)) throw new Error('Invalid rules');
  const area = rows * cols;
  if (blocked.length + input.moves.length > area) throw new Error('Too many placements');
  const grid = new Uint8Array(area);
  const validId = id => Number.isInteger(id) && id >= 0 && id < area;
  for (const id of blocked) {
    if (!validId(id) || grid[id]) throw new Error('Invalid blocker');
    grid[id] = 3;
  }
  const centerRow = Math.floor(rows / 2);
  const centerCol = Math.floor(cols / 2);
  const center = centerRow * cols + centerCol;
  function far(id) {
    return Math.abs(Math.floor(id / cols) - centerRow) > 1 || Math.abs(id % cols - centerCol) > 1;
  }
  if (opening !== 'free' && grid[center]) throw new Error('Blocked center');
  if (opening === 'center-reply' && !grid.some((cell, id) => !cell && far(id))) throw new Error('No distant reply');

  function legal(id, ply) {
    if (!validId(id) || grid[id]) return false;
    if (opening !== 'free' && ply === 0) return id === center;
    return opening !== 'center-reply' || ply !== 1 || far(id);
  }

  function runs(id, player) {
    const found = [];
    const row = Math.floor(id / cols);
    const col = id % cols;
    for (const [vr, vc] of [[1, 0], [0, 1], [1, -1], [1, 1]]) {
      const ends = [];
      let count = 1;
      for (const sign of [-1, 1]) {
        let r = row + vr * sign;
        let c = col + vc * sign;
        while (r >= 0 && r < rows && c >= 0 && c < cols && grid[r * cols + c] === player) {
          count++;
          r += vr * sign;
          c += vc * sign;
        }
        ends.push((r - vr * sign) * cols + c - vc * sign);
      }
      if (win === 'exact' ? count === k : count >= k) found.push({start: ends[0], end: ends[1], length: count});
    }
    return found;
  }

  let winner = 0;
  let lines = [];
  for (const [ply, id] of input.moves.entries()) {
    if (winner || !legal(id, ply)) throw new Error('Illegal replay move at ply ' + ply);
    const player = ply % 2 + 1;
    grid[id] = player;
    lines = runs(id, player);
    if (lines.length) winner = player;
  }
  return {grid, legal, runs, winner, lines, area, empty: area - input.moves.length - blocked.length};
}

export function verifyCertificate(position, cert, {explicit = false} = {}) {
  return checkCertificate(position, cert, explicit, 3);
}

function checkCertificate(position, cert, explicit, remaining) {
  const base = replay(position);
  const ply = position.moves.length;
  const player = ply % 2 + 1;
  if (cert?.version !== 1 || cert.player !== player || base.winner || !base.legal(cert.move, ply)) {
    throw new Error('Illegal certificate root');
  }
  if (cert.kind === 'no-segment') {
    if (possibleLine(base.grid, position.rules)) throw new Error('Draw still has a viable segment');
    return {outcome: 'draw', plies: 0, covered: 0};
  }
  if (cert.kind === 'tree') return verifyTree(base, ply, player, cert);
  if (cert.kind === 'chain') {
    if (!remaining || base.runs(cert.move, player).length) throw new Error('Invalid threat chain step');
    base.grid[cert.move] = player;
    if (!base.legal(cert.hole, ply + 1) || !base.legal(cert.hole, ply + 2) || !base.runs(cert.hole, player).length) {
      throw new Error('Invalid forcing hole');
    }
    let covered = 0;
    const defender = 3 - player;
    for (let reply = 0; reply < base.area; reply++) {
      if (!base.legal(reply, ply + 1)) continue;
      covered++;
      if (base.runs(reply, defender).length) throw new Error('Defender wins at ' + reply);
      if (explicit && reply !== cert.hole) {
        base.grid[reply] = defender;
        if (!base.legal(cert.hole, ply + 2) || !base.runs(cert.hole, player).length) {
          throw new Error('Uncovered chain defense at ' + reply);
        }
        base.grid[reply] = 0;
      }
    }
    const child = checkCertificate({...position, moves: [...position.moves, cert.move, cert.hole]}, cert.next, explicit, remaining - 1);
    if (child.outcome === 'draw') throw new Error('Threat chain continuation is a draw');
    return {plies: Math.max(3, child.plies + 2), covered: covered + child.covered};
  }
  if (cert.kind === 'immediate') {
    const lines = base.runs(cert.move, player);
    if (!lines.length) throw new Error('Claimed placement does not win');
    return {plies: 1, covered: 0, lines};
  }
  if (cert.kind !== 'fork' || !Array.isArray(cert.holes) || cert.holes.length !== 2 ||
      cert.holes[0] === cert.holes[1] || base.runs(cert.move, player).length) {
    throw new Error('Invalid fork shape');
  }
  base.grid[cert.move] = player;
  for (const hole of cert.holes) {
    if (!base.legal(hole, ply + 2) || !base.runs(hole, player).length) {
      throw new Error('Fork continuation does not win');
    }
  }
  const defender = 3 - player;
  let covered = 0;
  for (let reply = 0; reply < base.area; reply++) {
    if (!base.legal(reply, ply + 1)) continue;
    covered++;
    if (base.runs(reply, defender).length) throw new Error('Defender wins at ' + reply);
    if (explicit || cert.holes.includes(reply)) {
      base.grid[reply] = defender;
      const hole = cert.holes[0] === reply ? cert.holes[1] : cert.holes[0];
      if (!base.legal(hole, ply + 2) || !base.runs(hole, player).length) {
        throw new Error('Uncovered defense at ' + reply);
      }
      base.grid[reply] = 0;
    }
  }
  if (!covered) throw new Error('Fork placement ends with no defense');
  return {plies: 3, covered};
}

function verifyTree(base, ply, attacker, cert) {
  if (base.empty > 14 || cert.move !== cert.tree?.move) throw new Error('Invalid proof tree root');
  const squares = [];
  for (let id = 0; id < base.area; id++) if (!base.grid[id]) squares.push(id);
  let nodes = 0;
  let covered = 0;
  let plies = 0;
  function inspect(node, turn, winner) {
    if (++nodes > 30000 || typeof node !== 'object' || !node) throw new Error('Invalid proof tree node');
    if (winner || turn - ply >= squares.length) {
      if (winner !== attacker || node.end !== true || Object.keys(node).length !== 1) {
        throw new Error('Proof tree contains a nonwinning leaf');
      }
      plies = Math.max(plies, turn - ply);
      return;
    }
    const side = turn % 2 + 1;
    const moves = squares.filter(square => base.legal(square, turn));
    function step(move, next) {
      if (!moves.includes(move)) throw new Error('Illegal proof tree placement');
      base.grid[move] = side;
      try { inspect(next, turn + 1, base.runs(move, side).length ? side : 0); }
      finally { base.grid[move] = 0; }
    }
    if (side === attacker) step(node.move, node.next);
    else {
      if (!Array.isArray(node.replies) || node.replies.length !== moves.length ||
          moves.some((move, index) => move !== node.replies[index]?.move)) {
        throw new Error('Incomplete proof tree defense');
      }
      covered += moves.length;
      for (const {move, next} of node.replies) step(move, next);
    }
  }
  inspect(cert.tree, ply, 0);
  return {plies, covered, nodes};
}

// Row-major dynamic programming is independent of the engine's border walks.
function possibleLine(grid, {rows, cols, k}) {
  if (k > Math.max(rows, cols)) return false;
  const stride = cols + 2;
  for (const player of [1, 2]) {
    const down = new Uint16Array(stride);
    const fromLeft = new Uint16Array(stride);
    const fromRight = new Uint16Array(stride);
    for (let row = 0; row < rows; row++) {
      let across = 0;
      let previousLeft = 0;
      for (let col = 1; col <= cols; col++) {
        const cell = grid[row * cols + col - 1];
        const open = cell === player || cell === 0;
        across = open ? across + 1 : 0;
        down[col] = open ? down[col] + 1 : 0;
        const nextLeft = fromLeft[col];
        fromLeft[col] = open ? previousLeft + 1 : 0;
        previousLeft = nextLeft;
        fromRight[col] = open ? fromRight[col + 1] + 1 : 0;
        if (across >= k || down[col] >= k || fromLeft[col] >= k || fromRight[col] >= k) return true;
      }
    }
  }
  return false;
}
