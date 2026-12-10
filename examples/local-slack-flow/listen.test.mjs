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
test('retains requests posted during first-time pairing and setup recovery', async () => {
 const { mkdir, writeFile } = await import('node:fs/promises');
 const { main } = await import('./listen.mjs');
 const root=await mkdtemp(join(tmpdir(),'local-slack-setup-'));
 const mount=join(root,'mount'),state=join(root,'state');
 await mkdir(join(mount,'slack/channels',config.channelSegment),{recursive:true}); await mkdir(state);
 await writeFile(join(state,'listener.json'),JSON.stringify({since:Date.now(),channelSegment:config.channelSegment,allowedUsers:config.allowedUsers}));
 const beforePairing=Date.now()-10000; const stop=new AbortController();stop.abort();
 await main({RELAYFILE_MOUNT_PATH:mount,SLACK_CHANNEL_SEGMENT:config.channelSegment,SLACK_ALLOWED_USERS:config.allowedUsers.join(','),LOCAL_SLACK_STATE:state},{signal:stop.signal,since:beforePairing});
 const saved=JSON.parse(await readFile(join(state,'listener.json'),'utf8'));
 assert.equal(saved.since,beforePairing);
 assert.ok(requestFromRecord({...message,ts:((beforePairing+2000)/1000).toFixed(6)}, {...config,since:saved.since}));
});
