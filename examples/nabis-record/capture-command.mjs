import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, delimiter, join } from 'node:path';

export function executablePath() {
  return [...new Set([dirname(process.execPath), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin'])].join(delimiter);
}

/** Raw captures stay local; publish-evidence.mjs produces the redacted copies. */
export function captureCommand({ source, pin, output, name, executable, args, env, expected = 0, timeoutMs = 120_000 }) {
  const child = spawnSync(executable, args, {
    cwd: source, env, encoding: 'utf8', timeout: timeoutMs, maxBuffer: 2 * 1024 * 1024,
  });
  const quote = value => `'${value.replaceAll("'", "'\\''")}'`;
  const variables = Object.entries(env).map(([key, value]) => `${key}=${quote(value)}`).join(' ');
  const command = `env -i ${variables} ${[executable, ...args].map(quote).join(' ')}`;
  const capture = `UTC: ${new Date().toISOString()}\nCWD: ${source}\nSHA: ${pin}\nCOMMAND: ${command}\n` +
    `EXIT: ${child.status}\nSIGNAL: ${child.signal ?? 'none'}\nERROR: ${child.error?.message ?? 'none'}\n` +
    `ERROR_CODE: ${child.error?.code ?? 'none'}\nSTDOUT:\n${child.stdout ?? ''}\nSTDERR:\n${child.stderr ?? ''}`;
  writeFileSync(join(output, `${name}.txt`), `${capture.trimEnd()}\n`);
  assert.equal(child.status, expected, child.stderr || child.error?.message || child.stdout);
  return child.stdout;
}
