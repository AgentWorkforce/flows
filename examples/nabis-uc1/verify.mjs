import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { access, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { JournalClient } from '../../packages/sdk/dist/index.js';
import { orderedTasks, routes } from './contracts.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const gateway = join(root, 'slack-event.mjs');
const daemonBinary = resolve(process.env.RELAYFLOWD_BIN ?? 'kernel/target/debug/relayflowd');
const agentMode = process.argv.includes('--real-agent') ? 'real' : 'mock';
const trigger = JSON.parse(await readFile(join(root, 'fixtures/mention.json'), 'utf8'));
const approver = 'UAPPROVER1';
const fixtures = join(root, 'fixtures');
const cleanPath = (process.env.PATH ?? '').split(delimiter).filter(path => resolve(path) !== fixtures);
const state = await mkdtemp(join(tmpdir(), 'nabis-uc1-'));
const journal = join(state, 'journal');
const env = {
  ...process.env,
  RELAYFLOWD_BIN: daemonBinary,
  UC1_STATE_DIR: state,
  UC1_SLACK_MODE: 'mock',
  UC1_SLACK_TEAM: trigger.team_id,
  UC1_SLACK_CHANNEL: trigger.event.channel,
  UC1_SLACK_APPROVER: approver,
  PATH: (agentMode === 'mock' ? [fixtures, ...cleanPath] : cleanPath).join(delimiter),
};

let client;
let daemon;
let testRestartedDaemon = false;
const evidence = { agent: agentMode, slack: 'mock', shipment: 'simulation' };

async function send(event, expectedStatus = 0, refusal) {
  const child = spawnSync(process.execPath, [gateway, '-'], {
    env, encoding: 'utf8', input: JSON.stringify(event), timeout: 5 * 60_000,
  });
  assert.ifError(child.error);
  assert.equal(child.status, expectedStatus, child.stdout + child.stderr);
  if (refusal) {
    assert.match(child.stderr, refusal);
    return;
  }
  return JSON.parse(child.stdout);
}

function reply(mention, request, command = 'approve', overrides = {}) {
  return {
    type: 'event_callback', team_id: mention.team_id, event_id: 'EvMockDecision' + mention.event.ts.slice(-6),
    event: {
      type: 'message', user: approver, channel: mention.event.channel,
      ts: '1780000001.000001', thread_ts: mention.event.ts, text: `${command} ${request}`,
      ...overrides,
    },
  };
}

async function entries(runId) {
  const history = [];
  let fromSeq = 1;
  for (;;) {
    const { entries: page } = await client.journalRead(runId, fromSeq, 500);
    if (page.length === 0) return history;
    history.push(...page);
    fromSeq = page.at(-1).seq + 1;
  }
}

function completedSteps(history) {
  const steps = new Map();
  for (const entry of history) {
    if (entry.entry_type === 'stream.appended' && entry.payload.stream === 'authored-steps') {
      const step = entry.payload.message;
      if (step.state === 'completed') steps.set(step.step, step);
    }
  }
  return [...steps.values()];
}

async function output(step) {
  assert.ok(step);
  const completed = (await entries(step.runId)).filter(entry => entry.entry_type === 'step.completed'
    && entry.step_id === step.step && entry.payload.completionReason === 'success');
  assert.equal(completed.length, 1, step.step);
  return completed[0].payload.output;
}

function answerRecords(history) {
  return history.filter(entry => entry.entry_type === 'wait.completed' && entry.payload.completionReason === 'human_responded');
}

async function stopOwnedDaemon() {
  if (daemon?.exitCode !== null || daemon.signalCode !== null) return;
  const exited = once(daemon, 'exit');
  daemon.kill();
  await exited;
}

async function connect(socketPath) {
  const connection = new JournalClient(socketPath);
  await connection.connect();
  await connection.hello('nabis-uc1-proof');
  return connection;
}

try {
  if (agentMode === 'mock') {
    const shim = join(root, 'agent-cli');
    const missingCli = spawnSync(join(shim, 'codex'), ['login', 'status', '--help'], {
      env: { ...env, PATH: shim }, encoding: 'utf8', timeout: 2000,
    });
    assert.ifError(missingCli.error);
    assert.equal(missingCli.status, 127);
    assert.match(missingCli.stderr, /requires a Codex executable on PATH/u);
    evidence.shimOnlyPath = 'refused';
  }

  await access(daemonBinary);
  daemon = spawn(daemonBinary, ['--data-dir', journal, 'serve'], { stdio: ['ignore', 'ignore', 'inherit'] });
  for (let attempt = 0; ; attempt++) {
    try { await access(join(journal, 'connection.json')); break; }
    catch (error) { if (attempt === 100 || daemon.exitCode !== null) throw error; }
    await setTimeout(30);
  }

  const parked = await send(trigger, 3);
  assert.equal(parked.status, 'parked');
  assert.equal(parked.transport, 'mock');
  assert.equal(parked.humanWait.to, 'slack:@' + approver);
  client = await connect(parked.socketPath);

  const before = completedSteps(await entries(parked.runId));
  const planner = before.find(step => step.label === 'planner');
  const plan = await output(planner);
  const ordered = orderedTasks(plan);
  assert.ok(ordered);
  assert.deepEqual(before.filter(step => step.label?.startsWith('coder-')).map(step => step.label),
    ordered.map(task => `coder-${task.id}`));
  const firstReview = await output(before.find(step => step.label === 'review-first'));
  assert.equal(firstReview?.verdict, 'reject');
  assert.equal(firstReview.finding, 'missing-held-route');
  const repair = await output(before.find(step => step.label === 'repair'));
  assert.deepEqual(repair?.rules, routes);
  const review = await output(before.find(step => step.label === 'review-repair'));
  assert.equal(review?.verdict, 'approve');
  assert.ok(before.every(step => !step.step.startsWith('run-')));
  const parkedReplies = await Promise.all(before.filter(step => step.step.startsWith('slack-')).map(output));
  assert.deepEqual(parkedReplies.map(effect => effect.params.text.split('\n')[1]), [
    ':compass: *Lead*', ':hammer: *Coder*', ':mag: *Reviewer*', ':wrench: *Repair*',
    ':pause_button: *Waiting for human approval*',
  ]);
  assert.match(parkedReplies[2].params.text, /omitted the held-pickup rule/u);
  assert.match(parkedReplies[3].params.text, /held → manual-review/u);
  assert.equal((await readdir(join(journal, 'mock-writeback/slack'))).length, 5);

  if (agentMode === 'mock') {
    await send({ ...trigger, team_id: 'TOTHER1' }, 2, /outside the approved Slack workspace/u);
    await send({ ...trigger, event: { ...trigger.event, channel: 'COTHER1' } }, 2, /outside the approved Slack workspace/u);
    await send(reply(trigger, parked.request, 'approve', { user: 'UOTHER1' }), 2, /designated approver/u);
    await send(reply(trigger, parked.request, 'approve', { thread_ts: '1780000000.000099' }), 2, /run thread/u);
    await send(reply(trigger, parked.request, 'approve', { ts: trigger.event.ts }), 2, /predates the Slack approval prompt/u);
    await send(reply(trigger, parked.request, 'approve', { bot_id: 'BMOCK1' }), 2, /Expected an original message/u);
    const duplicate = await send(trigger);
    assert.deepEqual(duplicate, { duplicate: true, request: parked.request, runId: parked.runId });
    assert.equal(answerRecords(await entries(parked.runId)).length, 0);
    evidence.refusals = ['wrong workspace', 'wrong channel', 'wrong approver', 'wrong thread', 'stale reply', 'bot reply'];
  }

  if (agentMode === 'mock') {
    client.close();
    await stopOwnedDaemon();
    testRestartedDaemon = true;
  }
  const approve = reply(trigger, parked.request);
  const done = await send(approve);
  if (testRestartedDaemon) {
    const restarted = JSON.parse(await readFile(join(journal, 'connection.json'), 'utf8'));
    assert.notEqual(restarted.pid, daemon.pid);
    client = await connect(done.socketPath);
    evidence.resumedAfterDaemonRestart = true;
  }
  assert.equal(done.runId, parked.runId);
  assert.equal(done.completionReason, 'success');
  assert.equal(done.decision, 'approved');
  if (agentMode === 'mock') {
    assert.equal((await send(approve)).completionReason, 'success');
    await send({ ...approve, event_id: 'EvMockCompeting1', event: { ...approve.event, text: `decline ${parked.request}` } },
      2, /did not accept this Slack decision/u);
  }

  const history = await entries(parked.runId);
  const human = answerRecords(history);
  assert.equal(human.length, 1);
  const answer = human[0].payload.result;
  assert.equal(human[0].payload.wait_id, parked.humanWait.waitId);
  assert.equal(answer.answeredBy, 'slack:@' + approver);
  assert.equal(answer.answer, true);
  assert.ok(answer.note.includes(approve.event_id));
  const after = completedSteps(history);
  const simulation = after.filter(step => step.step.startsWith('run-'));
  assert.equal(simulation.length, 1);
  assert.ok(simulation[0].after.includes(parked.humanWait.waitId));
  const shipReceipt = JSON.parse((await output(simulation[0])).stdout_tail);
  assert.deepEqual(shipReceipt, { action: 'simulate-ship', request: parked.request, rules: routes });
  assert.deepEqual(after.filter(step => step.label), before.filter(step => step.label));

  const replies = (await Promise.all(after.filter(step => step.step.startsWith('slack-')).map(output)));
  assert.equal(replies.length, 6);
  assert.deepEqual(replies.slice(0, 5), parkedReplies);
  assert.equal((await readdir(join(journal, 'mock-writeback/slack'))).length, 6);
  for (const effect of replies) {
    assert.equal(effect.verb, 'reply');
    assert.equal(effect.params.threadTs, trigger.event.ts);
    assert.equal(effect.receipt.channel, trigger.event.channel);
    assert.match(effect.params.text, /^\[MOCK SLACK · SIMULATION\]/u);
  }
  assert.match(replies[5].params.text, /\*Lead summary\*[\s\S]+\*Done\*[\s\S]+\*Next\*[\s\S]+\*Blocked\* None\./u);
  evidence.approved = {
    runId: parked.runId, waitId: parked.humanWait.waitId, request: parked.request,
    plan, executionOrder: ordered.map(task => task.id), initialReview: firstReview, repair: repair.rules,
    finalReview: review, answer: { answeredBy: answer.answeredBy, note: answer.note, answer: answer.answer },
    result: done.completionReason, ship: shipReceipt,
    replies: replies.map(effect => ({ thread: effect.params.threadTs, text: effect.params.text, ...effect.receipt })),
  };

  if (agentMode === 'mock') {
    const second = { ...trigger, event_id: 'EvMockMention2', event: { ...trigger.event, ts: '1780000000.000002' } };
    const parked2 = await send(second, 3);
    assert.notEqual(parked2.runId, parked.runId);
    await send(reply(second, parked.request), 2, /run thread/u);
    const declined = await send(reply(second, parked2.request, 'decline'));
    assert.equal(declined.runId, parked2.runId);
    assert.equal(declined.decision, 'declined');
    assert.ok(declined.diagnostics.some(diagnostic => diagnostic.kind === 'run_declined'));
    const declinedHistory = await entries(parked2.runId);
    const declinedSteps = completedSteps(declinedHistory);
    assert.ok(declinedSteps.every(step => !step.step.startsWith('run-')));
    const verdict = JSON.parse((await output(declinedSteps.find(step => step.step.startsWith('complete-')))).stdout_tail);
    assert.equal(verdict.completionReason, 'declined');
    assert.equal(answerRecords(declinedHistory)[0].payload.result.answer, false);
    const summary = await output(declinedSteps.filter(step => step.step.startsWith('slack-')).at(-1));
    assert.equal(summary.params.threadTs, second.event.ts);
    assert.match(summary.params.text, /\*Blocked\* The designated approver declined\./u);
    evidence.declined = { runId: declined.runId, result: verdict.completionReason, thread: summary.params.threadTs, simulatedShip: false };
  }

  assert.ok(!(await readdir(journal)).includes('cloud-runs'));
  evidence.localCloudMirrorLedger = 'absent';
  console.log(JSON.stringify(evidence, null, 2));
} finally {
  client?.close();
  await stopOwnedDaemon();
  if (testRestartedDaemon) {
    try {
      const { pid } = JSON.parse(await readFile(join(journal, 'connection.json'), 'utf8'));
      if (pid !== daemon.pid) process.kill(pid, 'SIGTERM');
    } catch (error) {
      if (error.code !== 'ENOENT' && error.code !== 'ESRCH') throw error;
    }
  }
  await rm(state, { recursive: true, force: true });
}
