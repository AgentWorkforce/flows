import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { assertSharedReview } from './intake-evidence.mjs';
import { stopOwnedProcess } from './owned-process.mjs';
import { redactCapture, redactText } from './publish-evidence.mjs';

const report = JSON.parse(readFileSync(new URL('./evidence/uc2/uc2-replay.json', import.meta.url))).sharedReview;
test('shared-review evidence refuses missing IDs, replies and duplicate viewers', () => {
  assert.doesNotThrow(() => assertSharedReview(report));
  const missing = structuredClone(report);
  delete missing.messageId;
  for (const viewer of missing.viewers) delete viewer.observed;
  assert.throws(() => assertSharedReview(missing), /non-empty receipt ID/);
  const noReply = structuredClone(report); noReply.viewers[0].reply = '';
  assert.throws(() => assertSharedReview(noReply), /non-empty receipt ID/);
  const duplicate = structuredClone(report); duplicate.viewers[1].name = duplicate.viewers[0].name;
  assert.throws(() => assertSharedReview(duplicate));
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
});
test('cleanup signals its owned live child and accepts an already-exited child', async () => {
  const live = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  await once(live, 'spawn');
  assert.equal(await stopOwnedProcess(live), 'terminated');
  assert.equal(await stopOwnedProcess(live), 'already_exited');
  const exited = spawn(process.execPath, ['-e', ''], { stdio: 'ignore' });
  await once(exited, 'exit');
  assert.equal(await stopOwnedProcess(exited), 'already_exited');
  assert.equal(await stopOwnedProcess(undefined), 'not_started');
});
