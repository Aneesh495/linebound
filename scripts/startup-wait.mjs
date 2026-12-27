import {setTimeout as delay} from 'node:timers/promises';

// Only the offline browser acceptance startup uses the longer budget. The
// page and assertion deadlines remain unchanged. An exited child is terminal.
export async function awaitStartup(readiness, state, {attempts = 600, pause = delay} = {}) {
  let last;
  for (let i = 0; i < attempts; i++) {
    const reason = state();
    if (reason) throw new Error('Browser startup stopped: ' + reason);
    try {
      const result = await readiness();
      if (result) return result;
    } catch (error) {
      last = error;
    }
    if (i + 1 < attempts) await pause(50);
  }
  throw new Error('Timed out: Browser startup' + (last ? ' / ' + last.message : ''));
}
