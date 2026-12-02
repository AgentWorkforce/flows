// Capture only the pinned, fictional UC2 demo. No desktop or Slack access.
import assert from 'node:assert/strict';
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { assertPinnedCheckout } from './pinned-checkout.mjs';
import { captureCommand, executablePath } from './capture-command.mjs';
import { assertSharedReview } from './intake-evidence.mjs';

const pin = '89547eac169d3833d2db6c9cac298fe2b649d2d0';
const [sourceArg, outputArg] = process.argv.slice(2);
assert.ok(sourceArg && outputArg, 'Usage: node rehearse-intake.mjs INTAKE_CHECKOUT EVIDENCE_DIR');
const source = realpathSync(sourceArg);
const output = resolve(outputArg);
const env = { PATH: executablePath() };
assertPinnedCheckout(source, pin);
mkdirSync(output, { recursive: true });

function execute(name, args) {
  return captureCommand({ source, pin, output, name, executable: process.execPath, args, env });
}

console.log('SYNTHETIC DEMO — UC2 intake');
console.log('Synthetic Slack replay, real Relay handoffs. Scripted roles; no live model.');
console.log(`Pinned source: AgentWorkforce/relay@${pin}`);
console.log('Rebuilding the pinned Relay packages before executing the demo...');
captureCommand({ source, pin, output, name: 'uc2-build', executable: 'npm', args: ['run', 'build:core'], env });
assertPinnedCheckout(source, pin);
execute('uc2-tests', ['--test', 'demos/nabis-intake/intake.test.mjs']);
console.log('Fixture checks passed. Running the pinned local, loopback-only Relay demo...');
const report = JSON.parse(execute('uc2-run', ['demos/nabis-intake/run.mjs']));
assert.equal(report.event.source, 'fixture_replay');
assert.equal(report.handoffs.length, 4);
for (const handoff of report.handoffs) {
  assert.equal(handoff.state, 'read');
  assert.ok(handoff.messageId && handoff.deliveryId);
}
assert.equal(report.review.status, 'draft_only');
assert.equal(report.review.dedupe.existingRecordId, 'mock-crm-042');
assert.equal(report.review.findings.phone.status, 'unverifiable');
assert.equal(report.review.crmWrites, 0);
assertSharedReview(report.sharedReview);
writeFileSync(join(output, 'uc2-replay.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log('\nInput: [UC2 SYNTHETIC] intake juniper-001');
for (const handoff of report.handoffs) {
  console.log(`${handoff.from} -> ${handoff.to} | ${handoff.messageId} | ${handoff.state}`);
  await delay(700);
}
console.log('\nIndependent review: normalized email matched mock-crm-042.');
console.log('Phone: unverifiable; excluded from the proposed CRM fields.');
console.log('Send-back: reviewer returns findings to router; this case has no second repair round.');
console.log('\nRECORDING CUE — draft_only; CRM writes: 0');
console.log('This is where a human reviews the draft before any CRM change.');
console.log('Five-second presenter pause. This is not a durable human wait or a recorded approval.');
await delay(5000);
console.log('\nLocal cloud-workspace stand-in: two scripted viewers share one review thread.');
for (const viewer of report.sharedReview.viewers) {
  console.log(`${viewer.name}: observed ${viewer.observed}; reply ${viewer.reply}`);
}
console.log('\nFINAL — SYNTHETIC: reviewed draft only, unsupported phone omitted, zero CRM writes.');
console.log('Slack input and CRM are fixtures. Hosted execution and live Slack remain unverified.');
console.log('Pinned demo cleanup returned; child processes and in-memory workspace are closed by its finally block.');
captureCommand({ source, pin, output, name: 'source-status', executable: 'git', args: ['status', '--short'], env });
assertPinnedCheckout(source, pin);
console.log(`Captured commands, output and receipts: ${output}`);
