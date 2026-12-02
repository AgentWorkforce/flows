// Record UC1's real local durable wait with mock agents, Slack and approval.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve, delimiter } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const pin = '70f329dfbfcd16ce651ab676bd0b5bd17a36ef21';
const [sourceArg, outputArg] = process.argv.slice(2);
assert.ok(sourceArg && outputArg, 'Usage: node rehearse-flow.mjs FLOW_CHECKOUT EVIDENCE_DIR');
const source = realpathSync(sourceArg);
mkdirSync(resolve(outputArg), { recursive: true });
const output = realpathSync(outputArg);
const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: source, encoding: 'utf8' });
assert.equal(head.status, 0, head.stderr);
assert.equal(head.stdout.trim(), pin);
mkdirSync(output, { recursive: true });
const state = mkdtempSync(join(output, 'state-'));
const fixtureDir = join(source, 'examples/nabis-uc1/fixtures');
const env = {
  PATH: [fixtureDir, process.env.PATH].join(delimiter),
  RELAYFLOWD_BIN: join(source, 'kernel/target/debug/relayflowd'),
  UC1_STATE_DIR: state, UC1_SLACK_MODE: 'mock', UC1_SLACK_TEAM: 'TUC1DEMO',
  UC1_SLACK_CHANNEL: 'CUC1DEMO', UC1_SLACK_APPROVER: 'UAPPROVER1',
  AGENT_RELAY_HOME: join(state, 'empty-relay-config'),
  // The daemon canonicalizes its data directory; use macOS's physical tmp path.
  TMPDIR: realpathSync('/tmp'),
};
const { JournalClient } = await import(pathToFileURL(join(source, 'packages/sdk/dist/index.js')));
const gateway = 'examples/nabis-uc1/slack-event.mjs';
let client;
let ownedPid;

function execute(name, args, expected = 0) {
  const child = spawnSync(process.execPath, args, {
    cwd: source, env, encoding: 'utf8', timeout: 120_000, maxBuffer: 2 * 1024 * 1024,
  });
  const quote = value => `'${value.replaceAll("'", "'\\''")}'`;
  const variables = Object.entries(env).map(([key, value]) => `${key}=${quote(value)}`).join(' ');
  const command = `env -i ${variables} ${[process.execPath, ...args].map(quote).join(' ')}`;
  const capture = `UTC: ${new Date().toISOString()}\nCWD: ${source}\nSHA: ${pin}\nCOMMAND: ${command}\n` +
    `EXIT: ${child.status}\nSTDOUT:\n${child.stdout ?? ''}\nSTDERR:\n${child.stderr ?? ''}`;
  writeFileSync(join(output, `${name}.txt`), `${capture.trimEnd()}\n`);
  assert.equal(child.status, expected, child.stderr || child.error?.message || child.stdout);
  return JSON.parse(child.stdout);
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
  const verified = execute('uc1-verification', ['examples/nabis-uc1/verify.mjs']);
  writeFileSync(join(output, 'verification.json'), `${JSON.stringify(verified, null, 2)}\n`);
  console.log('Pinned verifier passed: rejection/repair, approval/decline, scope refusals, daemon restart.');
  console.log('\nFixture Slack prompt: <@UBOTDEMO> nabis-uc1');
  const parked = execute('uc1-park', [gateway, join(fixtureDir, 'mention.json')], 3);
  assert.equal(parked.status, 'parked');
  assert.equal(parked.transport, 'mock');
  const connection = JSON.parse(readFileSync(join(state, 'journal/connection.json'), 'utf8'));
  ownedPid = connection.pid;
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
  if (!ownedPid) {
    try { ownedPid = JSON.parse(readFileSync(join(state, 'journal/connection.json'), 'utf8')).pid; }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  if (ownedPid) {
    process.kill(ownedPid, 'SIGTERM');
    for (let attempt = 0; attempt < 30; attempt++) {
      try { process.kill(ownedPid, 0); } catch (error) {
        if (error.code === 'ESRCH') { console.log('Cleanup verified: owned demo daemon exited.'); ownedPid = undefined; break; }
        throw error;
      }
      await delay(100);
    }
    assert.equal(ownedPid, undefined, 'Owned demo daemon did not exit');
  }
  console.log(`Retained synthetic journals and command captures: ${state}`);
}
