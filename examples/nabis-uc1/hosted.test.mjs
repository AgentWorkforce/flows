import assert from 'node:assert/strict';
import { exec } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { getFlowDefinition } from '@relayflows/surface/runtime';
import uc1, { routes } from './uc1.flow.ts';

delete process.env.RELAYFLOWS_SLACK_MOCK;
const cloudRunId = 'cloud-run_test-1';
const cloudBase = 'https://flows.example.test/cloud';
process.env.RELAYFLOW_V2_CLOUD_RUN_ID = cloudRunId;
process.env.FLOWS_CLOUD_URL = cloudBase + '/';

const execCommand = promisify(exec);
const text = '<@U0B2596R7EZ> [UC1 SYNTHETIC] nabis-uc1';
const channel = 'C0B9Z4CLG1J';
const ts = '1780000000.000001';
const path = '/slack/channels/C0B9Z4CLG1J__watchdog-test/messages/1780000000_000001/meta.json';
const parentPath = path.replace('/messages/', '/threads/');
const trigger = {
  approver: 'khaliq',
  issue: { source: 'slack', body: text, channelId: channel, mentioned: true },
  event: { provider: 'slack', eventType: 'message.created', deliveryId: 'fixture-delivery', paths: [path] },
};
const record = { channel, ts, text, user: 'U0ADJH4P83T', is_bot: false, thread_ts: null };
const responses = {
  planner: { tasks: [
    { id: 'baseline', statuses: ['ready', 'canceled'], dependsOn: [] },
    { id: 'held', statuses: ['held'], dependsOn: ['baseline'] },
  ] },
  'coder-baseline': { rules: { ready: routes.ready, canceled: routes.canceled } },
  'coder-held': { rules: {} },
  'review-first': { verdict: 'reject', finding: 'missing-held-route' },
  repair: { rules: routes },
  'review-repair': { verdict: 'approve' },
};

async function rehearse(t, { input = trigger, message = record, approve = true, mountDelay = 0, mountedPath = path } = {}) {
  const fixture = await mkdtemp(join(tmpdir(), 'uc1-hosted-fixture-'));
  t.after(() => rm(fixture, { recursive: true, force: true }));
  const recordPath = join(fixture, mountedPath);
  await mkdir(dirname(recordPath), { recursive: true });
  const writeRecord = () => writeFile(recordPath, JSON.stringify(message));
  if (!mountDelay) await writeRecord();
  const calls = { commands: [], replies: [], agents: [], gates: [], verdict: '', repliesWhenPlannerStarts: 0 };
  await getFlowDefinition(uc1).body({
    async run(command) {
      calls.commands.push(command);
      const child = execCommand(command, {
        encoding: 'utf8', env: { PATH: process.env.PATH, RELAYFILE_MOUNT_PATH: fixture },
      });
      const mount = mountDelay && calls.commands.length === 1 ? delay(mountDelay).then(writeRecord) : undefined;
      const [result] = await Promise.all([child, mount]);
      return result.stdout;
    },
    async agent(name, { cli }) {
      assert.equal(cli, 'codex');
      assert.ok(responses[name]);
      if (name === 'planner') calls.repliesWhenPlannerStarts = calls.replies.length;
      calls.agents.push(name);
      return { completionReason: 'success', summary: JSON.stringify(responses[name]) };
    },
    slack: {
      async reply(channelId, thread, content) {
        assert.equal(channelId, channel);
        assert.equal(thread, ts);
        calls.replies.push(content);
      },
    },
    async human(question, recipient) {
      calls.gates.push({ question, recipient, repliesWhenParked: calls.replies.length });
      return approve;
    },
    done(verdict) { calls.verdict = verdict; },
  }, input);
  return calls;
}

test('uses the native approver gate between the role replies and simulated shipment', async t => {
  const calls = await rehearse(t, { message: { provider: 'slack', payload: record } });
  assert.equal(calls.verdict, 'success');
  assert.deepEqual(calls.agents, Object.keys(responses));
  assert.deepEqual(calls.gates, [{
    question: 'Approve simulated shipment for UC1-1780000000000001? Reply yes or no in this thread.',
    recipient: { to: 'khaliq' },
    repliesWhenParked: 5,
  }]);
  assert.equal(calls.replies.length, 6); // Cloud also delivers the approval prompt.
  assert.equal(calls.repliesWhenPlannerStarts, 1);
  assert.ok(calls.replies[0].endsWith(
    `*UC1 started*\n<${cloudBase}/dashboard/workflow/${cloudRunId}/runner|Open this run in Flows Cloud>`,
  ));
  assert.match(calls.replies.at(-1), /\*Lead summary\*[\s\S]+\*Blocked\* None\./u);
  assert.match(calls.commands.at(-1), /simulate-ship/u);
});

test('records a decline without a simulated shipment', async t => {
  const calls = await rehearse(t, { approve: false });
  assert.equal(calls.verdict, 'declined');
  assert.equal(calls.commands.length, 1);
  assert.match(calls.replies.at(-1), /designated approver declined/u);
});

test('verifies a top-level Slack mention from its mounted thread-parent record', async t => {
  const parent = { ...record, thread_ts: ts };
  const input = { ...trigger, event: { ...trigger.event, eventType: 'app_mention', paths: [parentPath, parentPath.replace('meta.json', 'replies/*')] } };
  const calls = await rehearse(t, {
    input, mountedPath: parentPath, message: { ...parent, raw_event: { ...parent, type: 'app_mention' } },
  });
  assert.equal(calls.verdict, 'success');
  assert.equal(calls.replies.length, 6);
  assert.equal(calls.repliesWhenPlannerStarts, 1);
});

test('finds the canonical thread-parent record when the event supplies only a channel alias', async t => {
  const alias = `/slack/channels/${channel}/threads/${ts}/meta.json`;
  const input = { ...trigger, event: { ...trigger.event, eventType: 'app_mention', paths: [alias] } };
  const parent = { ...record, thread_ts: ts };
  const calls = await rehearse(t, {
    input, mountedPath: parentPath, message: { ...parent, raw_event: { ...parent, type: 'app_mention' } },
  });
  assert.equal(calls.verdict, 'success');
  assert.ok(calls.commands[0].includes(parentPath));
  assert.deepEqual(calls.agents, Object.keys(responses));
});

test('drops empty query and fragment separators from the Cloud run link', async t => {
  t.after(() => { process.env.FLOWS_CLOUD_URL = cloudBase + '/'; });
  for (const separator of ['?', '#']) {
    process.env.FLOWS_CLOUD_URL = `${cloudBase}/${separator}`;
    const calls = await rehearse(t);
    assert.equal(calls.verdict, 'success');
    assert.ok(calls.replies[0].includes(`<${cloudBase}/dashboard/workflow/${cloudRunId}/runner|`));
  }
});

test('refuses Cloud bases the SDK rejects before it posts a link or runs an agent', async t => {
  t.after(() => { process.env.FLOWS_CLOUD_URL = cloudBase + '/'; });
  for (const base of ['http://flows.example.test/cloud', `${cloudBase}?foo=1`, `${cloudBase}#notes`, `${cloudBase}/%7C`]) {
    process.env.FLOWS_CLOUD_URL = base;
    const calls = await rehearse(t);
    assert.equal(calls.verdict, 'step_failed', base);
    assert.deepEqual([...calls.replies, ...calls.agents], []);
  }
});

test('waits for the exact canonical Slack record when the mirror starts late', async t => {
  const alias = `/slack/channels/${channel}/messages/${ts}.json`;
  const input = { ...trigger, event: { ...trigger.event, paths: [alias] } };
  const calls = await rehearse(t, {
    input,
    mountDelay: 300,
    message: { ...record, raw_event: { ...record, type: 'message' } },
  });
  assert.equal(calls.verdict, 'success');
  assert.ok(calls.commands[0].includes(path));
  assert.deepEqual(calls.agents, Object.keys(responses));
});

test('blocks other senders, bots, edits and thread replies before any agent or Slack step', async t => {
  for (const override of [
    { user: 'UOTHER123' }, { is_bot: true }, { edited_ts: '1780000000.000002' },
    { text: '<@UOTHER123> [UC1 SYNTHETIC] nabis-uc1' },
    { thread_ts: '1780000000.000002' }, { raw_event: { ...record, type: 'message', user: 'UOTHER123' } },
  ]) {
    const calls = await rehearse(t, { message: { ...record, ...override } });
    assert.equal(calls.verdict, 'step_failed');
    assert.equal(calls.commands.length, 1);
    assert.deepEqual([...calls.agents, ...calls.replies, ...calls.gates], []);
  }
});

test('refuses another channel, non-exact commands, other approvers and unrelated event paths', async t => {
  for (const input of [
    { ...trigger, issue: { ...trigger.issue, channelId: 'COTHER123' } },
    { ...trigger, issue: { ...trigger.issue, body: text + ' extra' } },
    { ...trigger, issue: { ...trigger.issue, body: text.replace('U0B2596R7EZ', 'UOTHER123') } },
    { ...trigger, issue: { ...trigger.issue, body: '[UC1 SYNTHETIC] nabis-uc1' } },
    { ...trigger, issue: { ...trigger.issue, mentioned: false } },
    { ...trigger, approver: 'other' },
    { ...trigger, event: { ...trigger.event, paths: [parentPath.replace('meta.json', 'replies/1780000001_000001/meta.json')] } },
    { ...trigger, event: { ...trigger.event, paths: [path, path.replace('000001', '000002')] } },
  ]) {
    const calls = await rehearse(t, { input });
    assert.equal(calls.verdict, 'step_failed');
    assert.deepEqual([...calls.commands, ...calls.agents, ...calls.replies, ...calls.gates], []);
  }
});
