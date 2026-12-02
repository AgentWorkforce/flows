// Record UC1's real local durable wait with mock agents, Slack and approval.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve, delimiter } from 'node:path';
import { homedir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { assertPinnedCheckout } from './pinned-checkout.mjs';
import { captureCommand, executablePath } from './capture-command.mjs';
import { stopOwnedProcess } from './owned-process.mjs';

const pin = '70f329dfbfcd16ce651ab676bd0b5bd17a36ef21';
const [sourceArg, outputArg] = process.argv.slice(2);
assert.ok(sourceArg && outputArg, 'Usage: node rehearse-flow.mjs FLOW_CHECKOUT EVIDENCE_DIR');
const source = realpathSync(sourceArg);
assertPinnedCheckout(source, pin);
mkdirSync(resolve(outputArg), { recursive: true });
const output = realpathSync(outputArg);
mkdirSync(output, { recursive: true });
const state = mkdtempSync(join(output, 'state-'));
const fixtureDir = join(source, 'examples/nabis-uc1/fixtures');
const env = {
  PATH: [fixtureDir, executablePath()].join(delimiter),
  RELAYFLOWD_BIN: join(source, 'kernel/target/debug/relayflowd'),
  UC1_STATE_DIR: state, UC1_SLACK_MODE: 'mock', UC1_SLACK_TEAM: 'TUC1DEMO',
  UC1_SLACK_CHANNEL: 'CUC1DEMO', UC1_SLACK_APPROVER: 'UAPPROVER1',
  AGENT_RELAY_HOME: join(state, 'empty-relay-config'),
  RELAYFLOWS_SLACK_MOCK: '1',
  // The daemon canonicalizes its data directory; use macOS's physical tmp path.
  TMPDIR: realpathSync('/tmp'),
};
const gateway = 'examples/nabis-uc1/slack-event.mjs';
let client;
let daemon;

function execute(name, args, expected = 0) {
  return JSON.parse(captureCommand({ source, pin, output, name, executable: process.execPath, args, env, expected }));
}

async function history(runId) {
  const all = [];
  for (let seq = 1;;) {
    const { entries } = await client.journalRead(runId, seq, 500);
    if (!entries.length) return all;
    all.push(...entries); seq = entries.at(-1).seq + 1;
  }
}
function steps(entries) {
  const completed = new Map();
  for (const e of entries) if (e.entry_type === 'stream.appended' && e.payload.stream === 'authored-steps'
    && e.payload.message.state === 'completed') completed.set(e.payload.message.step, e.payload.message);
  return [...completed.values()];
}
async function result(step) {
  assert.ok(step);
  const completions = (await history(step.runId)).filter(e => e.entry_type === 'step.completed'
    && e.step_id === step.step && e.payload.completionReason === 'success');
  assert.equal(completions.length, 1);
  return completions[0].payload.output;
}

try {
  console.log('SYNTHETIC DEMO — UC1 pickup routing');
  console.log('Mock Slack, mock model responses, fixture approver, simulated shipment. Real local Flows journal.');
  console.log(`Pinned source: AgentWorkforce/flows@${pin}`);
  console.log('Rebuilding the pinned Surface, SDK and daemon before importing generated code...');
  assert.equal(realpathSync(join(source, 'packages/sdk/node_modules/@relayflows/surface')),
    realpathSync(join(source, 'packages/surface')), 'Install the pinned local Surface into the SDK first');
  for (const pkg of ['surface', 'sdk']) captureCommand({ source, pin, output,
    name: `uc1-build-${pkg}`, executable: 'npm', args: ['run', 'build', '--prefix', `packages/${pkg}`], env });
  const cargo = join(homedir(), '.cargo/bin/cargo');
  assert.ok(existsSync(cargo), 'Build requires the existing Rust toolchain at ~/.cargo/bin/cargo');
  captureCommand({ source: join(source, 'kernel'), pin, output, name: 'uc1-build-daemon',
    executable: cargo, args: ['build', '--offline', '--locked', '-p', 'relayflowd'], env });
  assertPinnedCheckout(source, pin);
  const { JournalClient } = await import(pathToFileURL(join(source, 'packages/sdk/dist/index.js')));
  const verified = execute('uc1-verification', ['examples/nabis-uc1/verify.mjs']);
  writeFileSync(join(output, 'verification.json'), `${JSON.stringify(verified, null, 2)}\n`);
  writeFileSync(join(output, 'verification-context.json'), JSON.stringify({
    kind: 'context for unmodified pinned verifier stdout', sourceSha: pin,
    verifierRun: verified.approved.runId, approvalIdentity: 'client_asserted fixture; not authenticated Slack',
    note: 'The verifier summary omits attribution. The separate take records its full journal answer; these are different runs.',
  }, null, 2) + '\n');
  console.log('Pinned verifier passed: rejection/repair, approval/decline, scope refusals, daemon restart.');
  console.log('Approval identity is client asserted in every fixture run; no Slack authentication is demonstrated.');
  const journalDir = join(state, 'journal');
  daemon = spawn(env.RELAYFLOWD_BIN, ['--data-dir', journalDir, 'serve'], { env, stdio: 'ignore' });
  await new Promise((resolve, reject) => { daemon.once('spawn', resolve); daemon.once('error', reject); });
  for (let attempt = 0; !existsSync(join(journalDir, 'connection.json')); attempt++) {
    assert.ok(attempt < 100 && daemon.exitCode === null, 'Owned demo daemon failed to start');
    await delay(30);
  }
  assert.equal(JSON.parse(readFileSync(join(journalDir, 'connection.json'), 'utf8')).pid, daemon.pid);
  console.log('\nFixture Slack prompt: <@UBOTDEMO> nabis-uc1');
  const parked = execute('uc1-park', [gateway, join(fixtureDir, 'mention.json')], 3);
  assert.equal(parked.status, 'parked');
  assert.equal(parked.transport, 'mock');
  client = new JournalClient(parked.socketPath);
  await client.connect(); await client.hello('nabis-record-uc1');
  const before = await history(parked.runId), completed = steps(before);
  const plan = await result(completed.find(s => s.label === 'planner'));
  const firstReview = await result(completed.find(s => s.label === 'review-first'));
  const repair = await result(completed.find(s => s.label === 'repair'));
  const finalReview = await result(completed.find(s => s.label === 'review-repair'));
  assert.equal(firstReview.finding, 'missing-held-route');
  assert.equal(finalReview.verdict, 'approve');
  assert.ok(completed.every(s => !s.step.startsWith('run-')));
  console.log('Planner result (mock model fixture): ' + JSON.stringify(plan));
  console.log('Coder order: ' + completed.filter(s => s.label?.startsWith('coder-')).map(s => s.label).join(' -> '));
  console.log('Intentional send-back: ' + JSON.stringify(firstReview));
  console.log('Repair: ' + JSON.stringify(repair));
  console.log('Re-review: ' + JSON.stringify(finalReview) + '; deterministic routing checks passed.');
  console.log(`\nDURABLE WAIT: run ${parked.runId}; wait ${parked.humanWait.waitId}`);
  console.log(parked.humanWait.question);
  console.log('No simulated shipment yet. Holding the real wait for five seconds.');
  console.log('The next answer is a synthetic fixture decision, not human approval.');
  await delay(5000);
  const approve = JSON.parse(readFileSync(join(fixtureDir, 'approve.json'), 'utf8'));
  approve.event.text = `approve ${parked.request}`;
  const approvalPath = join(state, 'recording-approve.json');
  writeFileSync(approvalPath, JSON.stringify(approve), { mode: 0o600 });
  const done = execute('uc1-answer', [gateway, approvalPath]);
  assert.equal(done.completionReason, 'success');
  assert.equal(done.decision, 'approved');
  const after = await history(parked.runId);
  const answers = after.filter(e => e.entry_type === 'wait.completed' && e.payload.completionReason === 'human_responded');
  assert.equal(answers.length, 1);
  const shipment = await result(steps(after).find(s => s.step.startsWith('run-')));
  const summary = await result(steps(after).filter(s => s.step.startsWith('slack-')).at(-1));
  console.log('\nFixture answer recorded: ' + answers[0].payload.result.answeredBy);
  console.log('Simulated shipment: ' + shipment.stdout_tail.trim());
  console.log('Mock Slack final summary:\n' + summary.params.text);
  writeFileSync(join(output, 'take.json'), JSON.stringify({
    sha: pin, mode: 'fixture', parked, plan, firstReview, repair, finalReview,
    answer: answers[0].payload.result, shipment: JSON.parse(shipment.stdout_tail), summary: summary.params.text,
  }, null, 2) + '\n');
  console.log('\nFINAL — SYNTHETIC. Local execution; no live Slack or shipment API.');
  console.log('Runtime graph execution was real; graph content and all model responses came from fixtures.');
} finally {
  client?.close();
  console.log('Owned daemon cleanup: ' + await stopOwnedProcess(daemon));
  captureCommand({ source, pin, output, name: 'source-status', executable: 'git', args: ['status', '--short'], env });
  assertPinnedCheckout(source, pin);
  console.log(`Retained synthetic journals and command captures: ${state}`);
}
