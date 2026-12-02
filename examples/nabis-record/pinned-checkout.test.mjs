import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { assertPinnedCheckout } from './pinned-checkout.mjs';

test('pin refuses tracked source edits, including a staged edit hidden by its working copy', t => {
  const source = mkdtempSync(join(tmpdir(), 'synthetic-pin-test-'));
  t.after(() => rmSync(source, { recursive: true, force: true }));
  const git = args => {
    const result = spawnSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], { cwd: source, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  git(['init', '--quiet']);
  const script = join(source, 'fixture.mjs');
  writeFileSync(script, 'export const synthetic = true;\n');
  git(['add', 'fixture.mjs']);
  git(['-c', 'user.name=Synthetic Test', '-c', 'user.email=fixture@demo.example',
    '-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', 'Synthetic fixture']);
  const pin = git(['rev-parse', 'HEAD']);
  assert.doesNotThrow(() => assertPinnedCheckout(source, pin));
  assert.throws(() => assertPinnedCheckout(source, '0'.repeat(40)), /reviewed pin/);

  writeFileSync(script, 'export const synthetic = false;\n');
  assert.throws(() => assertPinnedCheckout(source, pin), /unstaged tracked changes/);
  git(['add', 'fixture.mjs']);
  assert.throws(() => assertPinnedCheckout(source, pin), /staged tracked changes/);

  // Combined diff against HEAD is empty here, but both index/worktree differ.
  writeFileSync(script, 'export const synthetic = true;\n');
  git(['diff', 'HEAD', '--quiet']);
  assert.throws(() => assertPinnedCheckout(source, pin), /tracked changes/);
});
