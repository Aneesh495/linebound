import test from 'node:test';
import assert from 'node:assert/strict';
import { Board } from '../src/board.mjs';
import { rank } from '../src/search.mjs';
import { ThreatGraph } from '../src/threats.mjs';

const MATE = 100000;
function integerControl(name, value, minimum = 0) {
  if (!Number.isSafeInteger(value) || value < minimum) {
    throw new RangeError(name + ' must be a safe integer >= ' + minimum);
  }
}

function checkDeadline(deadline) {
  if (!(deadline === Infinity || Number.isFinite(deadline))) throw new RangeError('Invalid search deadline');
}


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

function literalRank(board, {scan = 1800, width = 12, graph = null, attackOnly = false, deadline = Infinity} = {}) {
  integerControl('width', width, 1);
  integerControl('scan', scan);
  checkDeadline(deadline);
  const turn = board.turn;
  const ranked = [];
  const row = Math.floor(board.rules.rows / 2);
  const col = Math.floor(board.rules.cols / 2);
  let visited = 0;
  for (const id of activeFrontier(board)) {
    if (visited++ >= scan || performance.now() >= deadline) break;
    if (!board.legal(id)) continue;
    const [y, x] = board.xy(id);
    const own = board.winsAt(id, turn) ? MATE : spansScore(board, id, turn);
    const other = attackOnly ? 0 :
      board.winsAt(id, 3 - turn) ? MATE * 0.85 : spansScore(board, id, 3 - turn);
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



test('frontier heap preserves full-sort ranking, ties and graph reranking', () => {
  let state = 1701;
  const next = () => state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  let checked = 0;
  for (let seed = 0; seed < 40; seed++) {
    const board = new Board({rows: 23, cols: 29, k: 12, win: seed % 2 ? 'exact' : 'at-least'});
    while (board.ply < 35 && !board.done) {
      const id = next() % board.area;
      if (board.legal(id)) board.play(id);
    }
    if (board.done) continue;
    const before = board.position();
    for (const width of [1, 3, 12, 40, 500]) {
      for (const attackOnly of [false, true]) {
        const opts = {scan: 1700, width, attackOnly};
        assert.deepEqual(rank(board, opts), literalRank(board, opts));
        if (width <= 12) {
          assert.deepEqual(rank(board, {...opts, graph: new ThreatGraph(board)}),
            literalRank(board, {...opts, graph: new ThreatGraph(board)}));
        }
        checked++;
      }
    }
    assert.deepEqual(board.position(), before);
  }
  assert.ok(checked >= 300);
  console.log('bounded frontier exact rank controls:', checked);
});

test('paired frontier ranking benchmark including dense crossover', () => {
  const board = new Board({rows: 500, cols: 500, k: 30});
  for (let y = 10; y < 490; y += 14) {
    for (let x = 10; x < 490; x += 14) board.play(board.id(y,x));
  }
  const median = xs => [...xs].sort((a,b)=>a-b)[Math.floor(xs.length / 2)];
  const time = (fn, opts) => {
    const start = performance.now();
    const result = fn(board,opts);
    return [performance.now() - start, result];
  };
  for (const width of [12, 4000]) {
    const opts = {width, scan: 5000};
    const expected = literalRank(board,opts);
    time(literalRank,opts); time(rank,opts);
    const before = [], after = [];
    for (let trial = 0; trial < 6; trial++) {
      const methods = trial % 2 ? [[rank,after],[literalRank,before]] : [[literalRank,before],[rank,after]];
      for (const [fn, times] of methods) {
        const [ms,result] = time(fn,opts);
        assert.deepEqual(result,expected);
        times.push(ms);
      }
    }
    console.log(`frontier=${board.frontier.size} scan=5000 width=${width}: paired medians ${median(before).toFixed(3)} -> ${median(after).toFixed(3)} ms`);
  }
});


test('single-pass rank derives win and heuristic from one four-axis projection', () => {
  let oldCalls=0, newCalls=0, cases=0;
  for (const win of ['exact','at-least']) {
    const board=new Board({rows:160,cols:160,k:20,win});
    for(let y=6;y<154;y+=10) for(let x=6;x<154;x+=10) board.play(board.id(y,x));
    const original=board.spans;
    let calls=0;
    board.spans=function(...args){calls++;return original.apply(this,args)};
    for(const width of [1,12,5000]) for(const attackOnly of [true,false]) {
      const opts={scan:1800,width,attackOnly};
      calls=0; const expected=literalRank(board,opts); const baseline=calls;
      calls=0; const actual=rank(board,opts); const measured=calls;
      assert.deepEqual(actual,expected);
      assert.equal(measured*2,baseline);
      oldCalls+=baseline;newCalls+=measured;cases++;
    }
    // A gap that either wins exactly or creates an overline must preserve
    // the literal scorer's ordering and mate weighting, not just dense rows.
    const tactical=new Board({rows:11,cols:13,k:5,win});
    for(const col of [2,3,5,6,7]){
      tactical.play(tactical.id(4,col));tactical.play(tactical.id(9,col*2%13));
    }
    for(const attackOnly of [true,false]){
      assert.deepEqual(rank(tactical,{width:99,attackOnly}),literalRank(tactical,{width:99,attackOnly}));
      cases++;
    }
  }
  assert.equal(cases,16);
  console.log('single-pass exact rank projections:', oldCalls, '->', newCalls, 'across',cases,'cases');
});
