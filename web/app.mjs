import {Board} from '../src/board.mjs';
import {challenge} from '../src/challenge.mjs';
import {GridView} from './view.mjs';

const get = name => document.getElementById(name);
const field = name => get('setup').elements.namedItem(name);
const STORAGE = 'linebound.save.v1';
const MAX_TEXT = 8_500_000;
let board;
let moves = [];
let worker;
let proofPacket;
let watching = false;
let whenNext;
let errorTimer;
const player = value => value === 1 ? 'X' : 'O';
const view = new GridView(get('board'), get('map'), get('cursor-label'), place);

function notify(message) {
  const banner = get('error');
  clearTimeout(errorTimer);
  banner.hidden = !message;
  banner.textContent = message;
  if (message) errorTimer = setTimeout(() => { banner.hidden = true; }, 5000);
}

function persist() {
  try {
    localStorage.setItem(STORAGE, JSON.stringify({position: {...board.position(), moves}, ply: board.ply}));
  } catch {
    notify('The browser could not save this session. Export to keep the position.');
  }
}

function sync() {
  const {rows, cols, k, win, opening} = board.rules;
  const openingName = {free: 'Free placement', center: 'Center first', 'center-reply': 'Distant reply'}[opening];
  get('profile').textContent = rows + ' × ' + cols + ' · ' + (win === 'exact' ? 'Exactly ' : 'At least ') + k + ' · ' + openingName;
  get('turn').textContent = board.winner ? player(board.winner) + ' wins' : board.done ? 'Draw' : player(board.turn) + ' to move';
  get('turn-dot').style.background = (board.winner || board.turn) === 1 ? 'var(--accent)' : 'var(--cool)';
  get('timeline').max = moves.length;
  get('timeline').value = board.ply;
  get('ply').textContent = board.ply + ' / ' + moves.length;
  get('back').disabled = !board.ply;
  get('forward').disabled = board.ply === moves.length;
  get('undo').disabled = !board.ply;
  for (const id of ['analyze', 'bot']) get(id).disabled = Boolean(worker) || board.done;
  get('watch').textContent = watching ? 'Stop watching' : 'Watch bots';
  get('watch').setAttribute('aria-pressed', String(watching));
  get('watch').disabled = board.done && !watching;
  get('cancel').disabled = !worker && !watching;
  get('inspect-proof').hidden = !proofPacket;
  view.redraw();
}

function resetAnalysis() {
  proofPacket = null;
  get('analysis').textContent = 'Ready to analyze';
  view.witness = null;
}

function install(position, ply = position.moves.length) {
  const candidate = Board.load(position);
  if (!Number.isInteger(ply) || ply < 0 || ply > candidate.ply) throw new Error('Invalid replay cursor');
  stop();
  notify('');
  board = candidate;
  moves = [...position.moves];
  while (board.ply > ply) board.undo();
  view.setBoard(board);
  for (const key of ['rows', 'cols', 'k', 'win', 'opening']) field(key).value = board.rules[key];
  field('blocked').value = board.rules.blocked.length > 1000 ? '' :
    board.rules.blocked.map(id => board.xy(id).map(value => value + 1).join(',')).join(' ');
  resetAnalysis();
  persist();
  sync();
}

function stop(canceled = false) {
  if (worker) worker.terminate();
  worker = null;
  watching = false;
  clearTimeout(whenNext);
  if (board) {
    if (canceled) get('analysis').textContent = 'Search canceled';
    sync();
  }
}

function place(id, bot = false) {
  if (!board.legal(id)) {
    if (!bot) notify('That placement is illegal in this position.');
    return;
  }
  if (!bot) stop();
  moves = [...moves.slice(0, board.ply), id];
  board.play(id);
  if (!bot) {
    notify('');
    resetAnalysis();
  }
  if (board.done) stop();
  persist();
  sync();
}

function seek(ply) {
  stop();
  notify('');
  while (board.ply > ply) board.undo();
  while (board.ply < ply) board.play(moves[board.ply]);
  resetAnalysis();
  persist();
  sync();
}

function describe(result) {
  const location = result.move === null || result.move === undefined ? '' : ' at ' +
    board.xy(result.move).map(value => value + 1).join(', ');
  if (result.certificate) {
    if (result.outcome === 'draw') return 'Draw verified · No viable winning segment';
    const count = result.verification.covered;
    const kind = {
      fork: 'Fork verified across ' + count + ' replies',
      chain: 'Threat chain verified across ' + count + ' replies',
      immediate: 'Immediate win verified',
    }[result.certificate.kind];
    return kind + location;
  }
  if (result.status === 'exact') return 'Exact result · ' + result.outcome + location;
  return 'Unresolved · ' + result.nodes + ' nodes' + (result.timedOut ? ', timed out' : '') + location;
}

function analyze(apply = false) {
  if (worker || board.done) return;
  const active = new Worker(new URL('./worker.mjs', import.meta.url), {type: 'module'});
  worker = active;
  const position = board.position();
  resetAnalysis();
  get('analysis').textContent = 'Searching…';
  sync();
  function finish(message) {
    if (worker !== active) return;
    active.terminate();
    worker = null;
    if (message.error) {
      stop();
      get('analysis').textContent = message.error;
      return;
    }
    const {result} = message;
    const played = apply && result.move != null && board.legal(result.move);
    const description = describe(result);
    get('analysis').textContent = played ? 'Bot move from ply ' + position.moves.length + ': ' + description : description;
    view.witness = played || result.outcome === 'draw' ? null : result.move;
    if (result.certificate) {
      proofPacket = {version: 1, position, certificate: result.certificate, verification: result.verification};
    }
    if (played) place(result.move, true);
    if (watching && !board.done) whenNext = setTimeout(() => analyze(true), 250);
    sync();
  }
  active.onmessage = event => {
    if (worker !== active) return;
    if (event.data.phase === 'started') {
      get('analysis').textContent = 'Analyzing position…';
      return;
    }
    finish(event.data);
  };
  active.onerror = () => finish({error: 'The analysis worker could not finish.'});
  active.postMessage({position, options: watching && board.area > 16 ? {nodes: 50, time: 180, depth: 2, width: 6} : {nodes: 30000, chains: 2}});
}

get('setup').addEventListener('submit', event => {
  event.preventDefault();
  try {
    const rows = Number(field('rows').value);
    const cols = Number(field('cols').value);
    const k = Number(field('k').value);
    const blocked = field('blocked').value.trim().split(/\s+/).filter(Boolean).map(token => {
      if (!/^\d+,\d+$/.test(token)) throw new Error('Use row,column pairs separated by spaces.');
      const [row, col] = token.split(',').map(Number);
      if (row < 1 || row > rows || col < 1 || col > cols) throw new Error('Blocked cell is outside the board.');
      return (row - 1) * cols + col - 1;
    });
    install({version: 1, moves: [], rules: {rows, cols, k, blocked, win: field('win').value, opening: field('opening').value}});
  } catch (error) { notify(error.message); }
});
get('challenge').onclick = () => install(challenge());
get('back').onclick = () => seek(board.ply - 1);
get('forward').onclick = () => seek(board.ply + 1);
get('timeline').oninput = event => seek(Number(event.target.value));
get('undo').onclick = () => {
  if (!board.ply) return;
  seek(board.ply - 1);
  moves = moves.slice(0, board.ply);
  persist();
  sync();
};
get('analyze').onclick = () => analyze();
get('bot').onclick = () => analyze(true);
get('watch').onclick = () => {
  if (watching) stop(true);
  else {
    stop();
    watching = true;
    analyze(true);
  }
};
get('cancel').onclick = () => stop(true);
get('in').onclick = () => view.zoom(1.25);
get('out').onclick = () => view.zoom(.8);
get('fit').onclick = () => view.center();
function showJSON(value, proof) {
  get('dialog-title').textContent = proof ? 'Verified proof' : 'Position encoder';
  get('encoded-label').textContent = proof ?
    'Position, certificate, and verification result from ply ' + value.position.moves.length :
    'Versioned JSON for the selected replay position';
  get('encoded').readOnly = proof;
  get('encoded').value = JSON.stringify(value, null, 2);
  get('import').hidden = proof;
  get('position-status').textContent = '';
  get('position-dialog').showModal();
}
get('exchange').onclick = () => showJSON(board.position(), false);
get('inspect-proof').onclick = () => { if (proofPacket) showJSON(proofPacket, true); };
get('import').onclick = () => {
  try {
    if (get('encoded').value.length > MAX_TEXT) throw new Error('Position text exceeds the import limit.');
    install(JSON.parse(get('encoded').value));
    get('position-dialog').close();
  } catch (error) { get('position-status').textContent = error.message; }
};
get('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(get('encoded').value);
    get('position-status').textContent = 'Copied';
  } catch {
    get('encoded').select();
    get('position-status').textContent = 'Text selected for copying';
  }
};

try {
  const saved = JSON.parse(localStorage.getItem(STORAGE));
  if (saved) install(saved.position, saved.ply);
  else install({version: 1, rules: {rows: 3, cols: 3, k: 3}, moves: []});
} catch {
  install({version: 1, rules: {rows: 3, cols: 3, k: 3}, moves: []});
  notify('The saved session was invalid. Opened an empty board.');
}
