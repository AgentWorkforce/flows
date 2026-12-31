import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { delimiter, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { slackMount } from '../../packages/sdk/dist/slack-preflight.js';
import { record, TEAM_ID, USER_ID } from './contracts.ts';
import { requireMatch, socketCallback } from './slack-envelope.mjs';
import { createInbox } from './slack-inbox.mjs';

const channel = 'C0B9Z4CLG1J';
const bridge = fileURLToPath(new URL('./slack-event.mjs', import.meta.url));
const fixtures = fileURLToPath(new URL('./fixtures', import.meta.url));

async function openConnection(token, signal) {
  let response;
  try {
    response = await fetch('https://slack.com/api/apps.connections.open', {
      method: 'POST', headers: { Authorization: `Bearer ${token}` }, redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
    });
  } catch (error) {
    if (signal.aborted) throw error;
    console.error('UC1 Socket Mode connection request failed. Retrying.');
    return;
  }
  if (response.status === 429) {
    const retry = Number(response.headers.get('retry-after')) || 5;
    await delay(retry * 1000, undefined, { signal });
    return;
  }
  if (response.status === 408 || response.status >= 500) {
    console.error(`UC1 Socket Mode connection returned HTTP ${response.status}. Retrying.`);
    return;
  }
  if (!response.ok) throw new Error(`Slack refused apps.connections.open (HTTP ${response.status}).`);
  let data;
  try { data = await response.json(); }
  catch (error) {
    if (signal.aborted) throw error;
    console.error('UC1 could not read the Socket Mode response. Retrying.');
    return;
  }
  if (data?.ok === false && ['internal_error', 'service_unavailable', 'request_timeout'].includes(data.error)) {
    console.error('UC1 Socket Mode connection is temporarily unavailable. Retrying.');
    return;
  }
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

async function listen(url, config, signal, inbox) {
  const socket = new WebSocket(url);
  const close = () => socket.close();
  const handshake = setTimeout(close, 15_000);
  const accepting = new Set();
  signal.addEventListener('abort', close, { once: true });
  socket.addEventListener('message', ({ data }) => {
    let frame;
    try { frame = record(JSON.parse(data)); } catch { return; }
    if (frame.type === 'hello') {
      clearTimeout(handshake);
      console.log('UC1 is listening in #watchdog-test. Post @YourSlackApp nabis-uc1 as a new message. The Flows CLI will print the recording links here.');
    } else if (frame.type === 'disconnect') {
      close();
    } else if (typeof frame.envelope_id === 'string' && frame.envelope_id && !signal.aborted) {
      const callback = socketCallback(frame, config);
      const ack = () => {
        if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ envelope_id: frame.envelope_id }));
      };
      if (!callback) ack();
      else {
        const persisted = inbox.accept(callback).then(ack).catch(() => {
          console.error('UC1 could not save an accepted callback. Slack may redeliver it.');
        }).finally(() => accepting.delete(persisted));
        accepting.add(persisted);
      }
    }
  });
  try { await new Promise(done => socket.addEventListener('close', done, { once: true })); }
  finally {
    clearTimeout(handshake);
    signal.removeEventListener('abort', close);
    await Promise.all(accepting);
  }
}

async function dispatch(callback, env) {
  const child = spawn(process.execPath, [bridge, '-'], {
    env, detached: true, stdio: ['pipe', 'pipe', 'inherit'],
  });
  const exited = once(child, 'close');
  child.stdin.on('error', () => {}); // The child can fail preflight before reading stdin.
  child.stdin.end(JSON.stringify(callback));
  let stdout = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', chunk => { stdout += chunk; });
  const [status] = await exited;
  if (stdout) process.stdout.write(stdout);
  const report = stdout ? JSON.parse(stdout) : {};
  return status === 0 || Boolean(status === 3 && report.humanWait && !report.decision)
    || Boolean(report.completionReason && report.runId);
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
  Object.assign(env, {
    UC1_STATE_DIR: resolve(env.UC1_STATE_DIR), UC1_SLACK_MODE: 'live',
    UC1_SLACK_CHANNEL: channel, RELAYFLOWS_SLACK_MOCK: '0',
  });
  const inbox = await createInbox(join(env.UC1_STATE_DIR, 'inbox'), callback => dispatch(callback, env));
  await inbox.replay(payload => socketCallback({ type: 'events_api', envelope_id: 'replay', payload }, config));
  try {
    while (!signal.aborted) {
      const url = await openConnection(token, signal);
      if (url && !signal.aborted) await listen(url, config, signal, inbox);
      await delay(2000, undefined, { signal });
    }
  } finally {
    await inbox.drain();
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
