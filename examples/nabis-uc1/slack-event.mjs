import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { delimiter, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JournalClient } from '../../packages/sdk/dist/index.js';
import { readHumanWait } from '../../packages/sdk/dist/authored-human.js';
import { answerFlow } from '../../packages/sdk/dist/cli/answer.js';
import { runDirectFlow } from '../../packages/sdk/dist/cli/direct-run.js';
import { resumeFlow } from '../../packages/sdk/dist/cli/run.js';
import { ensureDaemon } from '../../packages/sdk/dist/daemon-lifecycle.js';
import { slackMount } from '../../packages/sdk/dist/slack-preflight.js';
import {
  approvalAttribution, approvalQuestion, approverIdentity, CHANNEL_ID, MOCK_PROMPT_TS,
  REQUEST_ID, SLACK_TS, TEAM_ID, USER_ID,
} from './contracts.ts';
import { decision, mention, readEnvelope, requireMatch } from './slack-envelope.mjs';

const flow = fileURLToPath(new URL('./uc1.flow.ts', import.meta.url));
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

// Use the same lifecycle as the CLI without the signed-in CLI's automatic
// dashboard reporting. Only Slack writeback uses an integration in live mode.
const localAgent = { localAgent: true };
const journalDir = config => join(config.state, 'journal');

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
  const { report, exitCode: status } = await runDirectFlow(flow, JSON.stringify(input), journalDir(config), {
    ...localAgent, authoredAdmissionKey: `nabis-${request}`,
  });
  if (status === 3 && report.humanWait) {
    const { to, question, waitId } = report.humanWait;
    const prompt = /^Approve simulated shipment for (UC1-[a-f0-9]{16}) \(Slack prompt ([\w.-]+)\)\?$/u.exec(question);
    const promptTs = prompt?.[2];
    const validTs = mode === 'mock' ? MOCK_PROMPT_TS.test(promptTs) : SLACK_TS.test(promptTs) && promptTs > event.ts;
    if (to !== approverIdentity(approver) || prompt?.[1] !== request || !validTs || !/^human-\d+$/u.test(waitId)) {
      throw new Error('The journaled approval question does not match the Slack prompt.');
    }
    const { runId, socketPath, humanWait } = report;
    await saveState(path, { input, runId, waitId, promptTs });
    const diagnostics = report.diagnostics.filter(diagnostic => diagnostic.severity === 'warning');
    return { status, report: { runId, socketPath, status: 'parked', humanWait, request, transport: mode, diagnostics } };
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
    await answerFlow(state.runId, state.waitId, approved, journalDir(config), { answeredBy: identity, note });
    recorded = await recordedDecision(daemon.socketPath, state);
  }
  if (recorded?.answeredBy !== identity || recorded.note !== note || recorded.answer !== approved) {
    throw new Error('This run did not accept this Slack decision.');
  }
  const { report, exitCode: status } = await resumeFlow(state.runId, journalDir(config), localAgent);
  return { status, report: { ...report, request, transport: config.mode, decision: approved ? 'approved' : 'declined' } };
}

try {
  const [eventPath, ...extra] = process.argv.slice(2);
  if (!eventPath || extra.length) throw new Error('Usage: node slack-event.mjs <verified-slack-event.json|->');
  const config = scope(process.env);
  let json = '';
  if (eventPath === '-') {
    process.stdin.setEncoding('utf8');
    for await (const chunk of process.stdin) json += chunk;
  } else {
    json = await readFile(eventPath, 'utf8');
  }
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
