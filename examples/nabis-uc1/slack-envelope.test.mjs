import assert from 'node:assert/strict';
import test from 'node:test';
import { socketCallback } from './slack-envelope.mjs';

const config = { team: 'TUC1DEMO', channel: 'C0B9Z4CLG1J', approver: 'UOPERATOR1', bot: 'UBOTDEMO' };
const mention = {
  type: 'app_mention', channel: config.channel, user: config.approver,
  ts: '1780000000.000001', text: '<@UBOTDEMO> nabis-uc1',
};
const approval = {
  type: 'message', channel: config.channel, user: config.approver, channel_type: 'channel',
  ts: '1780000001.000004', thread_ts: mention.ts, text: 'approve UC1-0123456789abcdef',
};
const frame = (event, overrides = {}) => ({
  type: 'events_api', envelope_id: 'slack-envelope',
  payload: { type: 'event_callback', team_id: config.team, event_id: 'EvTrigger1', event, ...overrides },
});

test('forwards the exact top-level mention and strips unrelated fields', () => {
  const result = socketCallback(frame({ ...mention, blocks: [] }, { token: 'fixture', authorizations: [] }), config);
  assert.deepEqual(result, { type: 'event_callback', team_id: config.team, event_id: 'EvTrigger1', event: mention });
});

test('only forwards a threaded decision with the demo command from the designated human', () => {
  const result = socketCallback(frame(approval), config);
  assert.equal(result.event.thread_ts, mention.ts);
  assert.equal(result.event.text, approval.text);
  assert.equal(result.event.channel_type, undefined);
  assert.equal(socketCallback(frame({ ...approval, text: 'decline UC1-0123456789abcdef' }), config).event.type, 'message');
  for (const change of [
    { thread_ts: undefined }, { thread_ts: 'bad' }, { text: 'unrelated text' },
    { user: 'UOTHER1' }, { bot_id: 'BSOMEBOT' }, { subtype: 'message_changed' },
  ]) assert.equal(socketCallback(frame({ ...approval, ...change }), config), undefined);
});

test('ignores other workspaces, channels, users, mentions, and envelope types', () => {
  for (const candidate of [
    frame(mention, { team_id: 'TOTHER1' }),
    frame(mention, { is_ext_shared_channel: true }),
    frame({ ...mention, channel: 'COTHER1' }),
    frame({ ...mention, user: 'UOTHER1' }),
    frame({ ...mention, text: '<@UOTHERBOT> nabis-uc1' }),
    frame({ ...mention, text: '<@UBOTDEMO> real customer task' }),
    frame({ ...mention, thread_ts: mention.ts }),
    { ...frame(mention), type: 'interactive' },
    { ...frame(mention), envelope_id: undefined },
  ]) assert.equal(socketCallback(candidate, config), undefined);
});
