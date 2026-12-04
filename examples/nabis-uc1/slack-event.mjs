import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { delimiter, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JournalClient } from '../../packages/sdk/dist/index.js';
import { readHumanWait } from '../../packages/sdk/dist/authored-human.js';
import { ensureDaemon } from '../../packages/sdk/dist/daemon-lifecycle.js';
import { slackMount } from '../../packages/sdk/dist/slack-preflight.js';
import {
  approvalAttribution, approvalQuestion, approverIdentity, CHANNEL_ID, MOCK_PROMPT_TS,
  REQUEST_ID, SLACK_TS, TEAM_ID, USER_ID,
} from './contracts.ts';
import { decision, mention, readEnvelope, requireMatch } from './slack-envelope.mjs';

const flow = fileURLToPath(new URL('./uc1.flow.ts', import.meta.url));
const flows = fileURLToPath(new URL('../../packages/sdk/dist/cli.js', import.meta.url));
const agentCli = fileURLToPath(new URL('./agent-cli', import.meta.url));
const fixtures = fileURLToPath(new URL('./fixtures', import.meta.url));

function scope(env) {
  const mode = requireMatch(env.UC1_SLACK_MODE ?? 'live', /^(mock|live)$/u, 'UC1_SLACK_MODE');
  const state = env.UC1_STATE_DIR;
  if (!state) throw new Error('Set UC1_STATE_DIR to a private local directory.');
  if (mode === 'live' && (!env.RELAYFILE_MOUNT_PATH || !slackMount(env))) {
    throw new Error('Live UC1 requires the existing approved Relayfile Slack mount.');
  }
  return {
    mode, state: resolve(state),
    team: requireMatch(env.UC1_SLACK_TEAM, TEAM_ID, 'approved Slack workspace ID'),
    channel: requireMatch(env.UC1_SLACK_CHANNEL, CHANNEL_ID, 'approved test channel ID'),
    approver: requireMatch(env.UC1_SLACK_APPROVER, USER_ID, 'designated approver Slack ID'),
  };
}

const journalDir = config => join(config.state, 'journal');

async function readText(stream) {
  stream.setEncoding('utf8');
  let text = '';
  for await (const chunk of stream) text += chunk;
  return text;
}

async function invokeFlows(config, command, args, admissionKey) {
  const env = { ...process.env };
  const options = ['--json', '--data-dir', journalDir(config)];
  if (command !== 'answer') {
    options.push('--local-agent');
    if (config.mode === 'live') options.push('--cloud-mirror');
  }
  if (config.mode === 'mock') {
    // An empty explicit token blocks the signed-in CLI's Cloud-login fallback.
    // Rehearsals run the same CLI without opening an Observer or Cloud session.
    Object.assign(env, { FLOWS_CLOUD_TOKEN: '', FLOWS_CLOUD_MIRROR: '0', FLOWS_NO_OBSERVER: '1' });
  }
  if (admissionKey) env.RELAYFLOW_AUTHORED_ADMISSION_KEY = admissionKey;

  // The CLI prints the Observer URL and dashboard receipt to the local
  // terminal as soon as they are available. Never include an Observer key
  // in the bridge's JSON receipt, state file, or Slack replies.
  const child = spawn(process.execPath, [flows, command, ...options, ...args], {
    env, stdio: ['ignore', 'pipe', 'inherit'],
  });
  const [[status], stdout] = await Promise.all([once(child, 'close'), readText(child.stdout)]);
  let report;
  try { report = JSON.parse(stdout); }
  catch { throw new Error(`flows ${command} did not return a JSON receipt (exit ${status ?? 'signal'}).`); }
  if (config.mode === 'live' && command !== 'answer' && report.runId && !report.observerUrl) {
    console.error('UC1 Observer link unavailable. Check the local Agent Relay workspace configuration.');
  }
  delete report.observerUrl;
  return { status, report };
}

function requestFor(config, thread) {
  const digest = createHash('sha256').update([config.mode, config.team, config.channel, thread].join('/')).digest('hex');
  return `UC1-${digest.slice(0, 16)}`;
}

async function readState(path) {
  try { return JSON.parse(await readFile(path, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}

async function saveState(path, state) {
  const temporary = `${path}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(state), { mode: 0o600, flag: 'wx' });
  await rename(temporary, path);
}

async function start(config, event, eventId) {
  if (event.thread_ts !== undefined || typeof event.text !== 'string' || !mention.test(event.text)) {
    throw new Error('Expected a top-level Slack app mention for nabis-uc1.');
  }
  const request = requestFor(config, event.ts);
  const path = join(config.state, `${request}.json`);
  const existing = await readState(path);
  if (existing) return { status: 0, report: { duplicate: true, request, runId: existing.runId } };

  const { mode, team, channel, approver } = config;
  const input = { mode, team, channel, approver, thread: event.ts, request, triggerEvent: eventId };
  const { report, status } = await invokeFlows(config, 'run', [flow, '--input', JSON.stringify(input)], `nabis-${request}`);
  if (status === 3 && report.humanWait) {
    const { to, question, waitId } = report.humanWait;
    const prompt = /^Approve simulated shipment for (UC1-[a-f0-9]{16}) \(Slack prompt ([\w.-]+)\)\?$/u.exec(question);
    const promptTs = prompt?.[2];
    const validTs = mode === 'mock' ? MOCK_PROMPT_TS.test(promptTs) : SLACK_TS.test(promptTs) && promptTs > event.ts;
    if (to !== approverIdentity(approver) || prompt?.[1] !== request || !validTs || !/^human-\d+$/u.test(waitId)) {
      throw new Error('The journaled approval question does not match the Slack prompt.');
    }
    const { runId, socketPath, humanWait, cloudRunId, dashboardUrl } = report;
    await saveState(path, { input, runId, waitId, promptTs });
    const diagnostics = report.diagnostics.filter(diagnostic => diagnostic.severity === 'warning');
    return { status, report: {
      runId, socketPath, status: 'parked', humanWait, request, transport: mode, diagnostics, cloudRunId, dashboardUrl,
    } };
  } else if (report.runId && report.completionReason && status !== 3) {
    await saveState(path, { input, runId: report.rootRunId ?? report.runId });
  }
  return { status, report: { ...report, request, transport: mode } };
}

async function recordedDecision(socketPath, state) {
  const client = new JournalClient(socketPath);
  try {
    await client.connect();
    await client.hello('nabis-uc1-slack-event');
    const { asked, answer } = await readHumanWait(client, state.runId, state.waitId);
    const to = approverIdentity(state.input.approver);
    const question = approvalQuestion(state.input.request, state.promptTs);
    if (asked.length === 0 || asked.some(wait => wait.to !== to || wait.question !== question)) {
      throw new Error('The run does not have this Slack approval question.');
    }
    return answer;
  } finally {
    client.close();
  }
}

async function answer(config, event, eventId) {
  const match = typeof event.text === 'string' ? decision.exec(event.text) : null;
  const request = requireMatch(match?.[2], REQUEST_ID, 'UC1 reply command');
  const thread = requireMatch(event.thread_ts, SLACK_TS, 'Slack approval thread timestamp');
  if (event.user !== config.approver || request !== requestFor(config, thread)) {
    throw new Error('Approval does not match the run thread and designated approver.');
  }
  const state = await readState(join(config.state, `${request}.json`));
  if (!state) return { status: 75, report: { status: 'retry', request, reason: 'The Slack approval prompt has no recorded park yet.' } };
  if (!state.waitId || state.input.approver !== config.approver || state.input.thread !== thread) {
    throw new Error('No matching run is waiting for Slack approval.');
  }
  const postedAt = config.mode === 'mock' ? thread : state.promptTs;
  if (event.ts <= postedAt) throw new Error('The decision predates the Slack approval prompt.');

  const approved = match[1] === 'approve';
  const note = `${approvalAttribution(state.input, state.promptTs)}${eventId}:${event.ts}`;
  const identity = approverIdentity(event.user);
  const daemon = await ensureDaemon(journalDir(config));
  if (daemon.kind !== 'attached') throw new Error(daemon.message ?? 'Could not attach to the local UC1 journal.');
  if (daemon.warning) console.error(`UC1 WARNING: ${daemon.warning}`);
  // Recheck the journal after the write so concurrent deliveries cannot resume
  // with a competing answer. The same Slack event can be retried after a crash.
  let recorded = await recordedDecision(daemon.socketPath, state);
  if (!recorded) {
    await invokeFlows(config, 'answer', [state.runId, state.waitId, approved ? 'yes' : 'no', '--by', identity, '--note', note]);
    recorded = await recordedDecision(daemon.socketPath, state);
  }
  if (recorded?.answeredBy !== identity || recorded.note !== note || recorded.answer !== approved) {
    throw new Error('This run did not accept this Slack decision.');
  }
  const { report, status } = await invokeFlows(config, 'resume', [state.runId]);
  return { status, report: { ...report, request, transport: config.mode, decision: approved ? 'approved' : 'declined' } };
}

try {
  const [eventPath, ...extra] = process.argv.slice(2);
  if (!eventPath || extra.length) throw new Error('Usage: node slack-event.mjs <verified-slack-event.json|->');
  const config = scope(process.env);
  const json = eventPath === '-' ? await readText(process.stdin) : await readFile(eventPath, 'utf8');
  const { event, eventId } = readEnvelope(JSON.parse(json), config);
  const work = join(config.state, 'work');
  await mkdir(work, { recursive: true, mode: 0o700 });
  if (config.mode === 'live') process.env.RELAYFILE_MOUNT_PATH = resolve(process.env.RELAYFILE_MOUNT_PATH);
  const pathEntries = (process.env.PATH ?? '').split(delimiter).filter(Boolean).map(path => resolve(path))
    .filter(path => config.mode !== 'live' || path !== fixtures);
  process.env.PATH = [agentCli, ...pathEntries.filter(path => path !== agentCli)].join(delimiter);
  process.chdir(work);
  process.env.RELAYFLOWS_SLACK_MOCK = config.mode === 'mock' ? '1' : '0';
  const { status, report } = event.type === 'app_mention'
    ? await start(config, event, eventId)
    : await answer(config, event, eventId);
  console.log(JSON.stringify(report));
  process.exitCode = status ?? 1;
} catch (error) {
  console.error(`UC1 REFUSED: ${error.message}`);
  process.exitCode = 2;
}
