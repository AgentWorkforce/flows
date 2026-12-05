import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createInbox } from './slack-inbox.mjs';

async function directoryFor(testContext) {
  const directory = await mkdtemp(join(tmpdir(), 'uc1-inbox-'));
  testContext.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

test('persists a callback privately before dispatch and coalesces concurrent redeliveries', async t => {
  const directory = await directoryFor(t);
  const callback = { event_id: 'EvApproval1', event: { ts: '1780000001.000001' } };
  const dispatched = [];
  const { promise: release, resolve } = Promise.withResolvers();
  const inbox = await createInbox(directory, async received => {
    await release;
    dispatched.push(received);
    return true;
  });
  await Promise.all([inbox.accept(callback), inbox.accept(callback)]);
  const path = join(directory, 'EvApproval1.json');
  assert.deepEqual(JSON.parse(await readFile(path, 'utf8')), callback);
  assert.equal((await stat(path)).mode & 0o777, 0o600);
  resolve();
  await inbox.drain();
  assert.deepEqual(dispatched, [callback]);
  assert.deepEqual(await readdir(directory), []);
});

test('retries the original callback and replays unfinished work in Slack timestamp order after restart', async t => {
  const directory = await directoryFor(t);
  const mention = { event_id: 'EvMention1', event: { ts: '1780000000.000001' } };
  const approval = { event_id: 'EvApproval1', event: { ts: '1780000001.000001', text: 'approve UC1-0123456789abcdef' } };
  const attempts = [];
  const firstInbox = await createInbox(directory, async received => {
    attempts.push(received);
    if (received === approval) throw new Error('simulated process failure');
    return false;
  }, { retryMs: 1 });
  await firstInbox.accept(approval);
  await firstInbox.accept(mention);
  await firstInbox.drain();
  assert.deepEqual(attempts, [approval, approval, mention, mention]);

  const replayed = [];
  const secondInbox = await createInbox(directory, async received => {
    replayed.push(received);
    return true;
  });
  await secondInbox.replay(callback => callback);
  await secondInbox.drain();
  assert.deepEqual(replayed, [mention, approval]);
  assert.deepEqual(await readdir(directory), []);
});
