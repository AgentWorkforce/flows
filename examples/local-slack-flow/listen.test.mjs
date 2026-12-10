import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { requestFromRecord, claim } from './listen.mjs';
const config = { channelId: 'C0123456789', channelSegment: 'C0123456789__watchdog-test', allowedUsers: ['U0123456789'], prefix: 'local-data-request:', since: 1000 };
const message = { channel: config.channelId, user: config.allowedUsers[0], text: 'local-data-request: total', ts: '1796922446.780069' };
test('accepts a canonical human message and keeps Slack text as data', () => {
  const r = requestFromRecord({ payload: message }, config);
  assert.equal(r.request, 'total'); assert.match(r.requestId, /^[a-f0-9]{32}$/);
  assert.equal(requestFromRecord({ payload: message }, config).requestId, r.requestId);
});
test('accepts a Slack mention before the request prefix', () => {
 assert.ok(requestFromRecord({payload: {...message, text: '<@U0APEXAMPLE> '+message.text}}, config));
});
test('rejects bots, replies, edits, wrong channels/users and old messages', () => {
  for (const patch of [{ bot_id: 'B123' }, { user_is_bot: true }, { thread_ts: '1796922400.000000' }, { edited_ts: '1' }, { channel: 'COTHER' }, { user: 'UOTHER' }, { text: 'anything else' }, { ts: '0.000001' }]) {
    assert.equal(requestFromRecord({ payload: { ...message, ...patch } }, config), undefined);
  }
  assert.equal(requestFromRecord({ payload: message, deleted: true }, config), undefined);
});
test('duplicate and concurrent deliveries admit work once across restarts', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'local-slack-admission-')); const path = join(dir, 'admission.json');
  const results = await Promise.all(Array.from({ length: 8 }, () => claim(path, { admitted: true })));
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal(await claim(path, {}), false);
  assert.deepEqual(JSON.parse(await readFile(path)), { admitted: true });
});
