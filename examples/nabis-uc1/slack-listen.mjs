import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { delimiter, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { slackMount } from '../../packages/sdk/dist/slack-preflight.js';
import { record, TEAM_ID, USER_ID } from './contracts.ts';
import { requireMatch, socketCallback } from './slack-envelope.mjs';

const channel = 'C0B9Z4CLG1J';
const bridge = fileURLToPath(new URL('./slack-event.mjs', import.meta.url));
const fixtures = fileURLToPath(new URL('./fixtures', import.meta.url));

async function openConnection(token, signal) {
  const response = await fetch('https://slack.com/api/apps.connections.open', {
    method: 'POST', headers: { Authorization: `Bearer ${token}` }, redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
  });
  if (response.status === 429) {
    const retry = Number(response.headers.get('retry-after')) || 5;
    await delay(retry * 1000, undefined, { signal });
    return;
  }
  if (!response.ok) throw new Error(`Slack refused apps.connections.open (HTTP ${response.status}).`);
  const data = await response.json();
  if (data?.ok !== true || typeof data.url !== 'string') {
    throw new Error('Slack refused apps.connections.open. Check Socket Mode and the app-level connections:write scope.');
  }
  let url;
  try { url = new URL(data.url); } catch { throw new Error('Slack returned an invalid Socket Mode URL.'); }
  if (url.protocol !== 'wss:' || !url.hostname.endsWith('.slack.com')) {
    throw new Error('Slack returned an invalid Socket Mode URL.');
  }
  return url;
}

async function listen(url, config, signal, deliver) {
  const socket = new WebSocket(url);
  const close = () => socket.close();
  const handshake = setTimeout(close, 15_000);
  signal.addEventListener('abort', close, { once: true });
  socket.addEventListener('message', ({ data }) => {
    let frame;
    try { frame = record(JSON.parse(data)); } catch { return; }
    if (frame.type === 'hello') {
      clearTimeout(handshake);
      console.log('UC1 is listening in #watchdog-test. Post @YourSlackApp nabis-uc1 as a new message. The Flows CLI will print the recording links here.');
    } else if (frame.type === 'disconnect') {
      close();
    } else if (typeof frame.envelope_id === 'string' && frame.envelope_id && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ envelope_id: frame.envelope_id }));
      const callback = socketCallback(frame, config);
      if (callback) deliver(callback);
    }
  });
  try { await new Promise(done => socket.addEventListener('close', done, { once: true })); }
  finally {
    clearTimeout(handshake);
    signal.removeEventListener('abort', close);
  }
}

async function dispatch(callback, env) {
  const child = spawn(process.execPath, [bridge, '-'], { env, stdio: ['pipe', 'inherit', 'inherit'] });
  const exited = once(child, 'close');
  child.stdin.on('error', () => {}); // The child can fail preflight before reading stdin.
  child.stdin.end(JSON.stringify(callback));
  const [status] = await exited;
  if (status === 75) console.error('UC1 is still waiting for the local park record. Send the approval command again once parked.');
  else if (status !== 0 && status !== 3) console.error('UC1 did not complete this event. See the bridge receipt above.');
}

async function main(signal) {
  const { UC1_SLACK_APP_TOKEN: token, ...env } = process.env;
  if (!token?.startsWith('xapp-')) throw new Error('Set UC1_SLACK_APP_TOKEN to an app-level Socket Mode token.');
  const config = {
    team: requireMatch(env.UC1_SLACK_TEAM, TEAM_ID, 'approved Slack workspace ID'),
    approver: requireMatch(env.UC1_SLACK_APPROVER, USER_ID, 'designated Slack operator ID'),
    bot: requireMatch(env.UC1_SLACK_BOT_USER, USER_ID, 'Slack app bot user ID'),
    channel,
  };
  if (!env.UC1_STATE_DIR) throw new Error('Set UC1_STATE_DIR to a private local directory.');
  if (!env.RELAYFILE_MOUNT_PATH || !slackMount(env)) {
    throw new Error('Set RELAYFILE_MOUNT_PATH to the approved Relayfile root containing slack/.');
  }
  env.PATH = (env.PATH ?? '').split(delimiter).filter(entry => entry && resolve(entry) !== fixtures).join(delimiter);
  if (spawnSync('codex', ['login', 'status'], { env, stdio: 'ignore', timeout: 10_000 }).status !== 0) {
    throw new Error('Sign in to the real Codex CLI on PATH before starting UC1.');
  }
  Object.assign(env, { UC1_SLACK_MODE: 'live', UC1_SLACK_CHANNEL: channel, RELAYFLOWS_SLACK_MOCK: '0' });

  // Serialize accepted callbacks, so an approval arriving just after Slack
  // renders the prompt waits for the bridge to persist the corresponding park.
  let queue = Promise.resolve();
  const pending = new Set();
  const deliver = callback => {
    if (signal.aborted || pending.has(callback.event_id)) return;
    pending.add(callback.event_id);
    queue = queue.then(() => dispatch(callback, env))
      .catch(() => console.error('UC1 could not start the local event bridge.'))
      .finally(() => pending.delete(callback.event_id));
  };
  try {
    while (!signal.aborted) {
      const url = await openConnection(token, signal);
      if (url && !signal.aborted) await listen(url, config, signal, deliver);
      await delay(2000, undefined, { signal });
    }
  } finally {
    await queue;
  }
}

const controller = new AbortController();
process.once('SIGINT', () => controller.abort());
process.once('SIGTERM', () => controller.abort());
try { await main(controller.signal); }
catch (error) {
  if (!controller.signal.aborted) {
    console.error(`UC1 LISTENER: ${error.message}`);
    process.exitCode = 1;
  }
}
