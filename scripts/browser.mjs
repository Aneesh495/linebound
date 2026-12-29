import {verifyCertificate} from '../src/oracle.mjs';
import {awaitStartup} from './startup-wait.mjs';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {access, mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {resolve, join} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as delay} from 'node:timers/promises';

const cliArgs = process.argv.slice(2);
if (cliArgs.includes('--help') || cliArgs.includes('-h')) {
  console.log('Usage: node scripts/browser.mjs [OUTPUT_DIR] [--smoke]');
  process.exit(0);
}
if (cliArgs[0]?.startsWith('-') && cliArgs[0] !== '--smoke') {
  console.error('Usage: node scripts/browser.mjs [OUTPUT_DIR] [--smoke]');
  process.exit(2);
}

const output = resolve(process.argv[2] ?? 'build/browser');
const smokeOnly = process.argv.slice(3).includes('--smoke');
const candidates = [
  process.env.LINEBOUND_CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

async function findChrome() {
  for (const file of candidates) {
    try { await access(file); return file; }
    catch { /* try the next executable */ }
  }
  throw new Error('Set LINEBOUND_CHROME to a Chrome or Chromium executable');
}

async function until(attempt, description, attempts = 160) {
  let failure;
  for (let i = 0; i < attempts; i++) {
    try {
      const result = await attempt();
      if (result) return result;
    } catch (error) { failure = error; }
    await delay(50);
  }
  throw new Error('Timed out: ' + description + (failure ? ' / ' + failure.message : ''));
}

class Session {
  constructor(socket) {
    this.socket = socket;
    this.pending = new Map();
    this.serial = 0;
    this.errors = [];
    socket.addEventListener('close', () => {
      for (const {fail, timer} of this.pending.values()) {
        clearTimeout(timer);
        fail(new Error('DevTools transport closed'));
      }
      this.pending.clear();
    });
    socket.addEventListener('message', message => {
      const data = JSON.parse(message.data);
      if (data.method === 'Runtime.exceptionThrown') this.errors.push(data.params.exceptionDetails);
      if (!data.id || !this.pending.has(data.id)) return;
      const {finish, fail, timer} = this.pending.get(data.id);
      this.pending.delete(data.id);
      clearTimeout(timer);
      if (data.error) fail(new Error(data.error.message));
      else finish(data.result);
    });
  }

  send(method, params = {}) {
    const id = ++this.serial;
    return new Promise((finish, fail) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        fail(new Error('DevTools call timed out: ' + method));
      }, 15000);
      this.pending.set(id, {finish, fail, timer});
      this.socket.send(JSON.stringify({id, method, params}));
    });
  }

  async run(expression) {
    const data = await this.send('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true});
    if (data.exceptionDetails) throw new Error(data.exceptionDetails.exception?.description ?? data.exceptionDetails.text);
    return data.result.value;
  }

  async key(key, code, keyCode) {
    const keys = {key, code, windowsVirtualKeyCode: keyCode};
    await this.send('Input.dispatchKeyEvent', {type: 'keyDown', ...keys});
    await this.send('Input.dispatchKeyEvent', {type: 'keyUp', ...keys});
  }

  async shot(name) {
    const {data} = await this.send('Page.captureScreenshot', {format: 'png', fromSurface: true});
    await writeFile(join(output, name + '.png'), Buffer.from(data, 'base64'));
  }
}

async function runBrowser(session, home) {
  const run = source => session.run(source);
  const click = name => run('document.getElementById(' + JSON.stringify(name) + ').click()');
  const status = id => run('document.getElementById(' + JSON.stringify(id) + ').textContent');
  const checks = [];

  await session.send('Runtime.enable');
  await session.send('Page.enable');
  await session.send('Emulation.setDeviceMetricsOverride', {width: 1260, height: 900, deviceScaleFactor: 1, mobile: false});
  await session.send('Page.navigate', {url: home});
  await until(async () => (await status('turn')) === 'X to move', 'new board');
  // A real pressed/released gesture can have no intervening pointermove.
  // Releasing over a different cell must not silently place a stone.
  await run('document.getElementById("board").scrollIntoView({block:"center"})');
  const boardPoint = await run('(() => { const r = document.getElementById("board").getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2}; })()');
  assert.equal(await run('document.elementFromPoint(' + boardPoint.x + ',' + boardPoint.y + ').id'), 'board');
  await session.send('Input.dispatchMouseEvent', {type:'mousePressed', button:'left', clickCount:1, ...boardPoint});
  await session.send('Input.dispatchMouseEvent', {type:'mouseReleased', button:'left', clickCount:1, x:boardPoint.x+40, y:boardPoint.y+40});
  assert.equal(await status('ply'), '0 / 0', 'A displaced release is not a tap');
  checks.push('displaced pointer release does not place');
  await run('document.getElementById("board").focus()');
  await session.key('Enter', 'Enter', 13);
  await session.key('ArrowLeft', 'ArrowLeft', 37);
  await session.key('Enter', 'Enter', 13);
  assert.equal(await status('ply'), '2 / 2');
  checks.push('keyboard placement');
  // At the start of this sequence, the keyboard cursor is on O's stone.
  const errorIsHidden = () => run('document.getElementById("error").hidden');
  await session.key('Enter', 'Enter', 13);
  assert.equal(await errorIsHidden(), false);
  assert.match(await status('error'), /illegal/);
  await session.key('ArrowUp', 'ArrowUp', 38);
  await session.key('Enter', 'Enter', 13);
  assert.equal(await status('ply'), '3 / 3');
  assert.equal(await errorIsHidden(), true, 'A legal move must clear the old placement error');
  await click('undo');
  assert.equal(await status('ply'), '2 / 2');
  checks.push('a corrected move clears the stale placement warning');
  await click('back');
  await session.send('Page.reload');
  await until(async () => (await status('ply')) === '1 / 2', 'persisted replay cursor');
  await click('forward');
  assert.equal(await status('ply'), '2 / 2');
  checks.push('replay and reload');

  await click('back');
  await click('back');
  assert.equal(await status('ply'), '0 / 2');
  await click('undo');
  assert.equal(await status('ply'), '0 / 2', 'Undo at the beginning must not erase the replay');
  assert.equal(await run('document.getElementById("undo").disabled'), true);
  await click('forward');
  await click('forward');
  assert.equal(await status('ply'), '2 / 2');
  checks.push('undo at the beginning preserves the replay');

  await run('document.getElementById("board").focus()');
  await session.key('Enter', 'Enter', 13);
  assert.equal(await errorIsHidden(), false, 'The replay starts with an illegal-placement warning');
  await click('back');
  assert.equal(await status('ply'), '1 / 2');
  assert.equal(await errorIsHidden(), true, 'Moving the replay cursor must clear the prior position warning');
  await click('forward');
  assert.equal(await status('ply'), '2 / 2');
  checks.push('replay clears a warning from the previous position');

  await click('exchange');
  await run('document.getElementById("encoded").value = "{bad"');
  await click('import');
  assert.ok(await status('position-status'));
  assert.equal(await status('ply'), '2 / 2');
  await run('document.getElementById("position-dialog").close()');
  checks.push('invalid import preserves session');

  await run('document.getElementById("board").focus()');
  await session.key('Enter', 'Enter', 13);
  assert.equal(await errorIsHidden(), false);
  await click('challenge');
  assert.equal(await errorIsHidden(), true, 'A newly loaded game must clear old placement warnings');
  checks.push('new positions clear stale warnings');
  await click('bot');
  await until(async () => (await status('turn')) === 'X wins', 'challenge bot placement');
  assert.match(await status('analysis'), /^Bot move from ply 58: Immediate win verified/);
  await click('inspect-proof');
  assert.match(await status('encoded-label'), /from ply 58/);
  await run('document.getElementById("position-dialog").close()');
  checks.push('applied bot proof is labeled with its original position');
  await click('challenge');
  if (smokeOnly) {
    assert.deepEqual(session.errors, []);
    return {checks};
  }
  await click('analyze');
  await until(async () => String(await status('analysis')).includes('Immediate win verified'), 'challenge verified');
  const witness = await status('analysis');
  await delay(100);
  await session.shot('challenge');
  await click('bot');
  await until(async () => (await status('turn')) === 'X wins', 'challenge bot placement');
  assert.equal(await status('ply'), '59 / 59');
  await click('inspect-proof');
  const proofPacket = JSON.parse(await run('document.getElementById("encoded").value'));
  assert.equal(proofPacket.position.moves.length, 58);
  assert.equal(proofPacket.certificate.kind, 'immediate');
  assert.deepEqual(verifyCertificate(proofPacket.position, proofPacket.certificate), proofPacket.verification);
  assert.equal(await run('document.getElementById("encoded").readOnly'), true);
  assert.equal(await run('document.getElementById("import").hidden'), true);
  await run('document.getElementById("position-dialog").close()');
  checks.push('proof export binds the pre-move position');
  await click('back');
  await click('back');
  await click('analyze');
  await until(async () => String(await status('analysis')).includes('Unresolved'), 'unresolved replay');
  const unresolved = await status('analysis');
  await session.shot('unresolved');
  checks.push('verified target-30 bot win and unresolved replay');

  await click('exchange');
  const stressPosition = {version: 1, rules: {rows: 1000, cols: 1000, k: 30}, moves: []};
  for (let i = 0; i < 1800; i++) stressPosition.moves.push((i * 7919 + 499000) % 1000000);
  await run('document.getElementById("encoded").value = ' + JSON.stringify(JSON.stringify(stressPosition)));
  await click('import');
  assert.equal(await status('ply'), '1800 / 1800');
  assert.match(await status('profile'), /1000 × 1000/);
  await session.send('Emulation.setDeviceMetricsOverride', {width: 1100, height: 790, deviceScaleFactor: 1, mobile: false});
  const frames = await run(`(async () => {
    const times = [];
    const canvas = document.getElementById('board');
    for (let i = 0; i < 36; i++) {
      const now = performance.now();
      canvas.dispatchEvent(new WheelEvent('wheel', {deltaY: i % 2 ? -50 : 50, clientX: 200, clientY: 210, cancelable: true}));
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      times.push(performance.now() - now);
    }
    return {samples: times, width: canvas.clientWidth, height: canvas.clientHeight};
  })()`);
  assert.ok(frames.width > 400 && frames.height > 250);
  const sorted = [...frames.samples].sort((a, b) => a - b);
  const p95 = sorted[Math.ceil(sorted.length * .95) - 1];
  assert.ok(p95 < 120, 'Sparse view p95 for two frames was ' + p95);
  await session.shot('stress');
  checks.push('maximum sparse viewport zoom and resize');

  await run(`(() => {
    const form = document.getElementById('setup');
    form.elements.rows.value = 4;
    form.elements.cols.value = 4;
    form.elements.k.value = 4;
    form.elements.blocked.value = '';
    form.requestSubmit();
  })()`);
  const canceled = await run(`(async () => {
    document.getElementById('analyze').click();
    const analysis = document.getElementById('analysis');
    await new Promise((done, fail) => {
      const timeout = setTimeout(() => { observer.disconnect(); fail(new Error('Worker did not start')); }, 1500);
      const observer = new MutationObserver(() => {
        if (analysis.textContent === 'Analyzing position…') {
          clearTimeout(timeout);
          observer.disconnect();
          done();
        }
      });
      observer.observe(analysis, {childList: true});
    });
    const searching = analysis.textContent;
    document.getElementById('cancel').click();
    return {searching, final: document.getElementById('analysis').textContent};
  })()`);
  assert.deepEqual(canceled, {searching: 'Analyzing position…', final: 'Search canceled'});
  assert.equal(await status('ply'), '0 / 0');
  checks.push('active exact search canceled');

  await run(`(() => {
    const form = document.getElementById('setup');
    form.elements.rows.value = 3;
    form.elements.cols.value = 3;
    form.elements.k.value = 3;
    form.requestSubmit();
  })()`);
  const mobile = {width: 390, height: 844, deviceScaleFactor: 2, mobile: true};
  await session.send('Emulation.setDeviceMetricsOverride', mobile);
  await session.send('Emulation.setTouchEmulationEnabled', {enabled: true, maxTouchPoints: 2});
  await click('fit');
  const point = await run(`(() => {
    const rect = document.getElementById('board').getBoundingClientRect();
    return {x: rect.x + rect.width / 2, y: rect.y + rect.height / 2};
  })()`);
  await session.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [point]});
  await session.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
  await until(async () => (await status('ply')) === '1 / 1', 'touch placement');
  await session.shot('mobile');
  await click('watch');
  await until(async () => /^Draw|wins$/.test(await status('turn')), 'watch bots finish');
  assert.equal(await status('turn'), 'Draw');
  checks.push('mobile touch and self-play completion');
  assert.deepEqual(session.errors, []);
  return {checks, witness, proofPacket, unresolved, canceled, frames: {...frames, p95}, mobile, stressPosition};
}

await mkdir(output, {recursive: true});
const profile = await mkdtemp(join(tmpdir(), 'linebound-chrome-'));
const chrome = await findChrome();
const server = spawn(process.execPath, ['scripts/serve.mjs'], {
  env: {...process.env, LINEBOUND_PORT: '0'}, stdio: ['ignore', 'pipe', 'inherit'],
});
const browser = spawn(chrome, [
  '--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--disable-background-networking',
  '--no-first-run', '--disable-breakpad', '--disable-crash-reporter', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
], {stdio: 'ignore'});
let browserError;
browser.once('error', error => { browserError = error; });
let socket;
let session;
try {
  const home = await new Promise((done, fail) => {
    server.once('error', fail);
    server.once('exit', code => fail(new Error('Server exited: ' + code)));
    server.stdout.once('data', data => done(data.toString().trim().split(' ').at(-1)));
  });
  const port = await awaitStartup(
    async () => (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0],
    () => browserError ? browserError.message
      : browser.exitCode !== null ? 'exit ' + browser.exitCode
      : browser.signalCode ? 'signal ' + browser.signalCode : null,
  );
  const endpoint = 'http://127.0.0.1:' + port;
  const pages = await (await fetch(endpoint + '/json/list')).json();
  socket = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl);
  await new Promise((done, fail) => {
    socket.addEventListener('open', done, {once: true});
    socket.addEventListener('error', fail, {once: true});
  });
  session = new Session(socket);
  const version = await session.send('Browser.getVersion');
  const checks = await runBrowser(session, home);
  const record = {browser: version.product, ...checks};
  await writeFile(join(output, 'browser.json'), JSON.stringify(record, null, 2) + '\n');
  console.log(JSON.stringify({browser: record.browser, checks: record.checks, p95: record.frames?.p95}));
} finally {
  server.kill();
  if (session && socket.readyState === WebSocket.OPEN) {
    await Promise.race([session.send('Browser.close').catch(() => {}), delay(600)]);
  }
  socket?.close();
  if (browser.exitCode === null && !browser.signalCode) {
    const ended = new Promise(done => browser.once('exit', done));
    await Promise.race([ended, delay(1200)]);
    if (browser.exitCode === null && !browser.signalCode) {
      browser.kill();
      await Promise.race([ended, delay(1000)]);
    }
  }
  await rm(profile, {recursive: true, force: true, maxRetries: 5, retryDelay: 200});
}
