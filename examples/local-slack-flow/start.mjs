import { RelayfileSetup } from '@relayfile/sdk/cli';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { main as listen, candidates } from './listen.mjs';

// Same pinned auth/refresh implementation used by the authenticated Flows CLI.
const sdkCli = import.meta.resolve('@relayflows/sdk/cli');
const { cloudRequest, cloudFetch, resolveCloudConnection } = await import(new URL('./cloud-http.js', sdkCli));
const here = dirname(fileURLToPath(import.meta.url));

export function workspaceFromWhoami(whoami) {
  const w = whoami?.currentWorkspace;
  if (!whoami?.authenticated || typeof whoami.user?.id !== 'string' || typeof w?.id !== 'string' || !/^rw_[a-f0-9]{8}$/.test(w.relay_workspace_id ?? '')) {
    throw new Error('Sign in with agent-relay cloud login and select your workspace, then run npm start again.');
  }
  return { id: w.id, fileId: w.relay_workspace_id, name: w.name, email: whoami.user?.email, userId: whoami.user.id };
}

export function ownerFromRecords(records, email) {
  if (!email) return;
  const ids = new Set(records.flatMap(record => {
    const m = record?.payload ?? record;
    return typeof m?.user_email === 'string' && m.user_email.toLowerCase() === email.toLowerCase()
      && /^U[A-Z0-9]+$/.test(m.user ?? '') && !m.user_is_bot && !m.bot_id && !m.is_bot ? [m.user] : [];
  }));
  return ids.size === 1 ? [...ids][0] : undefined;
}

export function pairingOwner(record, { code, since, channelId }) {
  const m = record?.payload ?? record;
  return !record?.deleted && m?.channel === channelId && /^U[A-Z0-9]+$/.test(m.user ?? '')
    && !m.bot_id && !m.is_bot && !m.user_is_bot && !m.subtype && !m.edited && !m.edited_ts
    && /^\d{10,}\.\d+$/.test(m.ts ?? '') && Number(m.ts) * 1000 >= since
    && (!m.thread_ts || m.thread_ts === m.ts) && typeof m.text === 'string' && m.text.replace(/^(?:<@[A-Z0-9]+>\s*)+/, '') === `local-data-pair: ${code}` ? m.user : undefined;
}

async function recordsAt(root) {
  const records = [];
  for (const path of await candidates(root)) {
    try { records.push(JSON.parse(await readFile(path, 'utf8'))); }
    catch (e) { if (e.code !== 'ENOENT' && !(e instanceof SyntaxError)) throw e; }
  }
  return records;
}

async function slack(workspaceId, endpoint, params) {
  const result = await cloudFetch('/api/v1/proxy/slack', {}, { method: 'POST', detail: true,
    body: JSON.stringify({ workspaceId, endpoint, method: 'GET', params }) });
  if (!result?.ok || !result.data?.ok) throw new Error('Slack is not ready in the selected workspace. Connect Slack in Flows → Connections, then retry.');
  return result.data;
}

async function findChannel(workspaceId, name) {
  let cursor = '';
  const matches = [];
  for (let page = 0; page < 100; page++) {
    const data = await slack(workspaceId, '/users.conversations', {
      types: 'public_channel,private_channel', exclude_archived: 'true', limit: '200', ...(cursor ? { cursor } : {}),
    });
    matches.push(...(data.channels ?? []).filter(c => c.name === name));
    cursor = data.response_metadata?.next_cursor?.trim() ?? '';
    if (!cursor) {
      if (matches.length === 1) return matches[0];
      throw new Error(`Slack cannot uniquely find #${name}. Invite the connected app to that channel, then retry.`);
    }
  }
  throw new Error('Slack channel listing did not finish; try again.');
}

export async function start(args = process.argv.slice(2)) {
  const startedAt = Date.now();
  let name;
  let checkOnly = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--channel' && name === undefined) name = args[++i];
    else if (args[i] === '--check') checkOnly = true;
    else throw new Error('Usage: npm start -- [--channel test-channel] [--check]');
  }
  if (!name) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    try { name = await rl.question('Which Slack channel should listen? '); } finally { rl.close(); }
  }
  name = name.trim().replace(/^#/, '');
  if (!/^[a-z0-9_-]{1,80}$/.test(name)) throw new Error('Enter a Slack channel name, e.g. test-channel.');
  const workspace = workspaceFromWhoami(await cloudRequest('/api/v1/auth/whoami', {}));
  const channel = await findChannel(workspace.id, name);
  if (!/^[CG][A-Z0-9]{7,}$/.test(channel.id ?? '')) throw new Error('Slack returned an invalid channel identity.');
  const slug = channel.name.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase();
  const segment = `${channel.id}__${slug}`;
  console.log(`Using your signed-in workspace: ${workspace.name}. Slack channel: #${name}.`);
  if (checkOnly) { console.log('CHECK PASSED: workspace and channel resolved from your existing Flows login. No IDs or new login needed.'); return; }
  const key = createHash('sha256').update(`${workspace.id}:${channel.id}:${workspace.userId}`).digest('hex').slice(0, 16);
  const state = join(homedir(), '.local', 'share', 'local-slack-flow', key);
  const mountRoot = join(state, 'mount');
  const channelRoot = join(mountRoot, 'slack', 'channels', segment);
  await mkdir(state, { recursive: true, mode: 0o700 });
  const auth = await resolveCloudConnection({});
  const setup = new RelayfileSetup({ cloudApiUrl: auth.baseUrl,
    accessToken: async () => (await resolveCloudConnection({})).token });
  const remotePath = `/slack/channels/${segment}`;
  const scopes = ['read', 'write'].flatMap(action => [
    `relayfile:fs:${action}:${remotePath}`, `relayfile:fs:${action}:${remotePath}/*`,
  ]);
  // Only this channel is mounted. Code, raw local data and journals stay outside it.
  process.env.RELAYFILE_MOUNT_PROVIDER = 'slack';
  process.env.RELAYFILE_MOUNT_FULL_PULL_MIN_INTERVAL = '1m';
  console.log('Starting the local Slack connection…');
  let mount;
  const stop = new AbortController();
  const shutdown = () => stop.abort();
  process.once('SIGINT', shutdown); process.once('SIGTERM', shutdown);
  try {
    mount = await setup.ensureMountedWorkspace({ workspaceId: workspace.fileId, localDir: channelRoot,
      remotePath, scopes, verifyProvider: false, background: true, readyTimeoutMs: 180_000, signal: stop.signal });
    let owner;
    let admittedSince = startedAt;
    try {
      const saved = JSON.parse(await readFile(join(state, 'owner.json'), 'utf8'));
      if (saved.workspaceId !== workspace.id || saved.cloudUserId !== workspace.userId || saved.channelId !== channel.id || !/^U[A-Z0-9]+$/.test(saved.userId ?? '')) throw new Error('Invalid saved listener identity.');
      owner = saved.userId;
      if (Number.isSafeInteger(saved.since)) admittedSince = saved.since;
      else {
        // Recover an interrupted first setup from the actual verified pairing.
        const pending = JSON.parse(await readFile(join(state, 'pairing.json'), 'utf8'));
        const paired = (await recordsAt(channelRoot)).some(r => pairingOwner(r, pending) === owner);
        if (!paired) throw new Error('Saved setup is incomplete; use a new setup directory and pair again.');
        admittedSince = pending.since;
        await writeFile(join(state, 'owner.json'), JSON.stringify({ ...saved, since: admittedSince }), { mode: 0o600 });
      }
    } catch (e) { if (e.code !== 'ENOENT') throw e; }
    if (owner) {
      // Pairing can arrive while an earlier setup process is stopping. Recover
      // requests after that verified pairing instead of losing them at restart.
      try {
        const pending = JSON.parse(await readFile(join(state, 'pairing.json'), 'utf8'));
        if ((await recordsAt(channelRoot)).some(r => pairingOwner(r, pending) === owner)) {
          admittedSince = Math.min(admittedSince, pending.since);
          await writeFile(join(state, 'owner.json'), JSON.stringify({ workspaceId: workspace.id, cloudUserId: workspace.userId, channelId: channel.id, userId: owner, since: admittedSince }), { mode: 0o600 });
        }
      } catch (e) { if (e.code !== 'ENOENT') throw e; }
    }
    if (!owner) {
      owner = ownerFromRecords(await recordsAt(channelRoot), workspace.email);
      if (!owner) {
        let pairing;
        try {
          pairing = JSON.parse(await readFile(join(state, 'pairing.json'), 'utf8'));
          if (pairing.channelId !== channel.id || !/^[a-f0-9]{32}$/.test(pairing.code ?? '')
            || !Number.isSafeInteger(pairing.since) || pairing.since > Date.now() || Date.now() - pairing.since > 600_000) pairing = undefined;
        } catch (e) { if (e.code !== 'ENOENT') throw e; }
        pairing ??= { code: randomBytes(16).toString('hex'), since: startedAt, channelId: channel.id };
        await writeFile(join(state, 'pairing.json'), JSON.stringify(pairing), { mode: 0o600 });
        admittedSince = pairing.since;
        console.log(`One-time setup: post this in #${name} to authorize your Slack account:\nlocal-data-pair: ${pairing.code}`);
        const deadline = pairing.since + 10 * 60_000;
        while (!owner && !stop.signal.aborted && Date.now() < deadline) {
          const records = await recordsAt(channelRoot);
          owner = records.map(r => pairingOwner(r, pairing)).find(Boolean);
          if (!owner) await delay(1000, undefined, { signal: stop.signal });
        }
        if (!owner) throw new Error('Slack pairing was not completed. Run npm start again to retry.');
      }
      await writeFile(join(state, 'owner.json'), JSON.stringify({ workspaceId: workspace.id, cloudUserId: workspace.userId, channelId: channel.id, userId: owner, since: admittedSince }), { mode: 0o600 });
    }
    console.log(`Ready. Send local-data-request: synthetic total in #${name}. Leave this terminal open; Ctrl+C stops it.`);
    await listen({ ...process.env, RELAYFILE_MOUNT_PATH: mountRoot, SLACK_CHANNEL_SEGMENT: segment,
      SLACK_ALLOWED_USERS: owner, LOCAL_SLACK_STATE: join(state, 'listener'),
      FLOWS_BIN: join(here, 'node_modules', '.bin', process.platform === 'win32' ? 'flows.cmd' : 'flows') }, { signal: stop.signal, since: admittedSince });
  } catch (e) { if (!stop.signal.aborted) throw e; }
  finally { process.removeListener('SIGINT', shutdown); process.removeListener('SIGTERM', shutdown); await mount?.stop(); }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  start().catch(e => { console.error(e.message); process.exitCode = 1; });
}
