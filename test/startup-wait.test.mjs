import {test} from 'node:test';
import assert from 'node:assert/strict';
import {awaitStartup} from '../scripts/startup-wait.mjs';

test('startup accepts a delayed readiness signal without extending action deadlines', async () => {
  let tries = 0;
  let pauses = 0;
  const result = await awaitStartup(async () => ++tries === 200 ? 'ready' : null,
    () => null, {pause: async ms => { assert.equal(ms, 50); pauses++; }});
  assert.equal(result, 'ready');
  assert.equal(pauses, 199);
});

test('startup retains the final readiness error and stops on process exit', async () => {
  let calls = 0;
  await assert.rejects(awaitStartup(async () => {
    calls++;
    throw new Error('not ready');
  }, () => null, {attempts: 3, pause: async () => {}}), /Timed out: Browser startup \/ not ready/);
  assert.equal(calls, 3);
  let polls = 0;
  await assert.rejects(awaitStartup(async () => { polls++; return null; },
    () => polls ? 'exit 1' : null, {pause: async () => {}}), /Browser startup stopped: exit 1/);
  assert.equal(polls, 1);
});
