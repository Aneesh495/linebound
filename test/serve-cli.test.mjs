import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';

const script = fileURLToPath(new URL('../scripts/serve.mjs', import.meta.url));
const args = port => ({env: {...process.env, LINEBOUND_PORT: port}});

test('the server diagnoses an invalid port before starting', () => {
  for (const port of ['', ' ', '1.5', 'bad', '65536']) {
    const result = spawnSync(process.execPath, [script], {...args(port), encoding: 'utf8', timeout: 1500});
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /^LINEBOUND_PORT must be an integer from 0 to 65535\./);
    assert.doesNotMatch(result.stderr, /\n\s+at /);
  }
});

test('an occupied port reports a clear error and port zero serves the game', {timeout: 5000}, async () => {
  const primary = spawn(process.execPath, [script], args('0'));
  const closed = once(primary, 'close');
  try {
    const [start] = await once(primary.stdout, 'data');
    const address = String(start).match(/http:\/\/127\.0\.0\.1:(\d+)\/web\//);
    assert.ok(address);
    const response = await fetch(address[0]);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /Linebound/);
    const result = spawnSync(process.execPath, [script], {...args(address[1]), encoding: 'utf8', timeout: 1500});
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, new RegExp('Port ' + address[1] + ' is already in use'));
    assert.doesNotMatch(result.stderr, /\n\s+at /);
  } finally {
    primary.kill();
    await closed;
  }
});
