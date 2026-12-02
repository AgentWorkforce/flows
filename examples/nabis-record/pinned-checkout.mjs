import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

/** A commit label is valid only when tracked execution inputs match it. */
export function assertPinnedCheckout(source, pin) {
  const git = args => spawnSync('git', args, { cwd: source, encoding: 'utf8' });
  const head = git(['rev-parse', 'HEAD']);
  assert.equal(head.status, 0, head.stderr || 'Could not read the source commit');
  assert.equal(head.stdout.trim(), pin, 'Source checkout must match the reviewed pin');
  for (const [label, args] of [
    ['unstaged', ['diff', '--quiet', '--no-ext-diff', '--no-textconv', '--']],
    ['staged', ['diff', '--cached', '--quiet', '--no-ext-diff', '--no-textconv', '--']],
  ]) {
    const diff = git(args);
    assert.equal(diff.status, 0,
      `Refusing ${label} tracked changes in the pinned source checkout. ${diff.stderr}`);
  }
}
