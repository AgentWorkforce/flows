import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, readdir, readFile, writeFile, open, realpath } from 'node:fs/promises';
import { resolve, join, relative, isAbsolute, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

export function requestFromRecord(record, config) {
  const m = record?.payload ?? record;
  if (record?.deleted || !m || m.channel !== config.channelId || m.bot_id || m.user_is_bot || m.is_bot
    || m.subtype || !config.allowedUsers.includes(m.user)
    || typeof m.text !== 'string'
    || !/^\d{10,}\.\d+$/.test(m.ts ?? '')
    || Number(m.ts) * 1000 < config.since) return;
  if ((m.thread_ts && m.thread_ts !== m.ts) || m.edited || m.edited_ts) return;
  const text = m.text.replace(/^(?:<@[A-Z0-9]+>\s*)+/, '');
  if (!text.startsWith(config.prefix)) return;
  return { channelSegment: config.channelSegment, threadTs: m.ts,
    request: text.slice(config.prefix.length).trim(),
    requestId: createHash('sha256').update(`${config.channelId}:${m.ts}`).digest('hex').slice(0, 32) };
}

export async function candidates(root) {
  const files = [];
  for (const dir of ['threads', 'messages']) {
    let entries;
    try { entries = await readdir(join(root, dir), { withFileTypes: true }); }
    catch (e) { if (e.code === 'ENOENT') continue; throw e; }
    for (const entry of entries) {
      if (entry.isDirectory()) files.push(join(root, dir, entry.name, 'meta.json'));
      else if (entry.isFile() && entry.name.endsWith('.json')) files.push(join(root, dir, entry.name));
    }
  }
  return files.sort();
}

export async function claim(path, value) {
  try {
    const file = await open(path, 'wx', 0o600);
    try { await file.writeFile(JSON.stringify(value)); await file.sync(); } finally { await file.close(); }
    const parent = await open(dirname(path), 'r');
    try { await parent.sync(); } finally { await parent.close(); }
    return true;
  } catch (e) { if (e.code === 'EEXIST') return false; throw e; }
}

async function run(request, config) {
  const directory = join(config.state, request.requestId);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  // Keep admission on success, failure and crash. Never blindly repeat work.
  if (!await claim(join(directory, 'admission.json'), { request, admittedAt: new Date().toISOString() })) return;
  const input = join(directory, 'input.json');
  await writeFile(input, JSON.stringify(request), { mode: 0o600 });
  const out = await open(join(directory, 'result.json'), 'w', 0o600);
  const err = await open(join(directory, 'stderr.log'), 'w', 0o600);
  const args = ['run', join(config.cwd, 'data-request.flow.ts'), '--input', input,
    '--local-agent', '--json', '--no-observer-link', '--data-dir', join(directory, 'journal')];
  await writeFile(join(directory, 'command.json'), JSON.stringify({ executable: config.flows, args, cwd: config.cwd }), { mode: 0o600 });
  console.log(JSON.stringify({ event: 'local_run_started', requestId: request.requestId, pid: process.pid }));
  try {
    const childEnv = { ...process.env, RELAYFILE_MOUNT_PATH: config.mount,
      AGENT_RELAY_HOME: join(config.state, 'no-cloud-auth'), FLOWS_CLOUD_MIRROR: '0' };
    delete childEnv.FLOWS_CLOUD_TOKEN;
    const child = spawn(config.flows, args, { cwd: config.cwd, stdio: ['ignore', out.fd, err.fd],
      env: childEnv });
    const code = await new Promise((yes, no) => { child.once('error', no); child.once('close', yes); });
    await writeFile(join(directory, 'exit.json'), JSON.stringify({ code, finishedAt: new Date().toISOString() }), { mode: 0o600 });
    console.log(JSON.stringify({ event: code === 0 ? 'local_run_succeeded' : 'local_run_needs_attention', requestId: request.requestId, code }));
  } finally { await out.close(); await err.close(); }
}

export async function main(env = process.env, { signal, since = Date.now() } = {}) {
  if (!Number.isSafeInteger(since) || since < 0 || since > Date.now()) throw new Error('Invalid listener start time');
  const mount = await realpath(env.RELAYFILE_MOUNT_PATH ?? './relayfile-mount');
  const channelSegment = env.SLACK_CHANNEL_SEGMENT;
  const channelId = channelSegment?.split('__')[0];
  const allowedUsers = (env.SLACK_ALLOWED_USERS ?? '').split(',').filter(Boolean);
  if (!/^[CG][A-Z0-9]{7,}(?:__[a-z0-9-]+)?$/.test(channelSegment ?? '')
    || !allowedUsers.length || allowedUsers.some(u => !/^U[A-Z0-9]+$/.test(u))) {
    throw new Error('Set SLACK_CHANNEL_SEGMENT and SLACK_ALLOWED_USERS (comma-separated Slack user IDs)');
  }
  const state = resolve(env.LOCAL_SLACK_STATE ?? './local-slack-state');
  await mkdir(state, { recursive: true, mode: 0o700 });
  const canonicalState = await realpath(state);
  const inside = relative(mount, canonicalState);
  if (!inside || (!isAbsolute(inside) && inside !== '..' && !inside.startsWith('../'))) throw new Error('State must be outside the synced mount');
  let epoch;
  try { epoch = JSON.parse(await readFile(join(state, 'listener.json'), 'utf8')); }
  catch (e) {
    if (e.code !== 'ENOENT') throw e;
    if (!Number.isSafeInteger(since) || since < 0 || since > Date.now()) throw new Error('Invalid listener start time');
    epoch = { since, channelSegment, allowedUsers };
    await writeFile(join(state, 'listener.json'), JSON.stringify(epoch), { flag: 'wx', mode: 0o600 });
  }
  if (epoch.channelSegment !== channelSegment || JSON.stringify(epoch.allowedUsers) !== JSON.stringify(allowedUsers)) {
    throw new Error('Use a new state directory when changing the channel or allowed users');
  }
  // A request posted during first-time pairing must remain eligible after
  // setup finishes. Admission files still prevent repeating any started work.
  if (epoch.since > since) {
    epoch.since = since;
    await writeFile(join(state, 'listener.json'), JSON.stringify(epoch), { mode: 0o600 });
  }
  const config = { mount, state, channelSegment, channelId, allowedUsers, since: epoch.since,
    prefix: env.SLACK_REQUEST_PREFIX ?? 'local-data-request:',
    cwd: dirname(fileURLToPath(import.meta.url)), flows: env.FLOWS_BIN ?? 'flows' };
  if (!config.prefix.trim()) throw new Error('Request prefix must not be empty');
  const root = await realpath(join(mount, 'slack', 'channels', channelSegment));
  console.log(JSON.stringify({ event: 'listener_ready', channelId, prefix: config.prefix, pid: process.pid }));
  while (!signal?.aborted) {
    for (const path of await candidates(root)) {
      let record;
      try { record = JSON.parse(await readFile(path, 'utf8')); }
      catch (e) { if (e.code === 'ENOENT' || e instanceof SyntaxError) continue; throw e; }
      const request = requestFromRecord(record, config);
      if (request) await run(request, config);
    }
    await delay(1000, undefined, { signal });
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(e => { console.error(e.message); process.exitCode = 1; });
}
