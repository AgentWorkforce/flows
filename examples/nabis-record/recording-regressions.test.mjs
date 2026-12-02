import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { assertSharedReview } from './intake-evidence.mjs';
import { stopOwnedProcess } from './owned-process.mjs';
import { redactCapture, redactText } from './publish-evidence.mjs';
import { assertPublishedCastMatches } from './audit-captures.mjs';
import { captureCommand } from './capture-command.mjs';

const report = JSON.parse(readFileSync(new URL('./evidence/uc2/uc2-replay.json', import.meta.url))).sharedReview;
test('shared-review evidence refuses missing/reused IDs and duplicate viewers', () => {
  assert.doesNotThrow(() => assertSharedReview(report));
  const missing = structuredClone(report);
  delete missing.messageId;
  for (const viewer of missing.viewers) delete viewer.observed;
  assert.throws(() => assertSharedReview(missing), /non-empty receipt ID/);
  const noReply = structuredClone(report); noReply.viewers[0].reply = '';
  assert.throws(() => assertSharedReview(noReply), /non-empty receipt ID/);
  const duplicate = structuredClone(report); duplicate.viewers[1].name = duplicate.viewers[0].name;
  assert.throws(() => assertSharedReview(duplicate));
  const reusedReply = structuredClone(report); reusedReply.viewers[1].reply = reusedReply.viewers[0].reply;
  assert.throws(() => assertSharedReview(reusedReply), /distinct/);
  const postAsReply = structuredClone(report); postAsReply.viewers[0].reply = postAsReply.messageId;
  assert.throws(() => assertSharedReview(postAsReply), /distinct/);
});
test('redaction masks identities and aliases while preserving cast timing and receipt IDs', () => {
  const text = "PATH='/Users/fixture/.personal/bin:/bin' /Users/fixture/Projects/AgentWorkforce/flows-wt/demo /Volumes/Fixture Drive/AgentWorkforce/flows-wt/demo";
  const redacted = redactText(text);
  assert.equal(redacted, "PATH='<EXECUTABLE_PATH>' <WORKTREES>/demo <WORKTREES>/demo");
  const cast = [{ version: 2, command: text }, [5.25, 'o', `${text}\nreceipt-123`]].map(JSON.stringify).join('\n');
  const result = redactCapture(cast, 'cast').trim().split('\n').map(JSON.parse);
  assert.equal(result[1][0], 5.25);
  assert.ok(result[1][2].includes('receipt-123'));
  assert.ok(!result[1][2].includes('/Users/fixture'));
  const optionalHeader = [{ version: 2, width: 80, height: 24 }, [0, 'o', 'hello']].map(JSON.stringify).join('\n');
  const optionalResult = JSON.parse(redactCapture(optionalHeader, 'cast').split('\n')[0]);
  assert.ok(!Object.hasOwn(optionalResult, 'command'));
});
test('cast audit rejects changed payloads even when event times/types are retained', () => {
  const raw = [{ version: 2 }, [1, 'o', 'receipt-original']].map(JSON.stringify).join('\n');
  const published = redactCapture(raw, 'cast');
  assert.doesNotThrow(() => assertPublishedCastMatches(raw, published));
  assert.throws(() => assertPublishedCastMatches(raw, published.replace('receipt-original', 'receipt-replaced')),
    /payloads differ/);
});
test('cleanup handles live, already-exited and SIGTERM-ignoring owned children', async () => {
  const live = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  await once(live, 'spawn');
  assert.equal(await stopOwnedProcess(live), 'terminated');
  assert.equal(await stopOwnedProcess(live), 'already_exited');
  const exited = spawn(process.execPath, ['-e', ''], { stdio: 'ignore' });
  await once(exited, 'exit');
  assert.equal(await stopOwnedProcess(exited), 'already_exited');
  assert.equal(await stopOwnedProcess(undefined), 'not_started');
  const stubborn = spawn(process.execPath, ['-e', 'process.on("SIGTERM", () => {}); console.log("ready"); setInterval(() => {}, 1000)'],
    { stdio: ['ignore', 'pipe', 'ignore'] });
  await once(stubborn.stdout, 'data');
  assert.equal(await stopOwnedProcess(stubborn, { graceMs: 50, killMs: 2000 }), 'killed');
  assert.equal(stubborn.signalCode, 'SIGKILL');
});
test('failed spawn and timeout captures retain error and signal diagnostics', t => {
  const output = mkdtempSync(join(tmpdir(), 'synthetic-capture-errors-'));
  t.after(() => rmSync(output, { recursive: true, force: true }));
  const options = { source: output, output, pin: 'synthetic fixture', env: {} };
  assert.throws(() => captureCommand({ ...options, name: 'missing', executable: 'nonexistent-recording-fixture', args: [] }));
  assert.match(readFileSync(join(output, 'missing.txt'), 'utf8'), /ERROR_CODE: ENOENT/);
  assert.throws(() => captureCommand({ ...options, name: 'timeout', executable: process.execPath,
    args: ['-e', 'setInterval(() => {}, 1000)'], timeoutMs: 100 }));
  const capture = readFileSync(join(output, 'timeout.txt'), 'utf8');
  assert.match(capture, /ERROR_CODE: ETIMEDOUT/);
  assert.match(capture, /SIGNAL: SIGTERM/);
});
