// @relayfile-slack-channel C0B9Z4CLG1J
import { flow, type AgentResult, type Ctx } from '@relayflows/surface';

export const TEAM_ID = /^T[A-Z0-9]{2,31}$/u;
export const CHANNEL_ID = /^[CG][A-Z0-9]{2,31}$/u;
export const USER_ID = /^[UW][A-Z0-9]{2,31}$/u;
export const EVENT_ID = /^Ev[A-Za-z0-9]{2,32}$/u;
export const SLACK_TS = /^\d{10}\.\d{6}$/u;
export const REQUEST_ID = /^UC1-[a-f0-9]{16}$/u;
export const MOCK_PROMPT_TS = /^mock-slack-[a-zA-Z0-9-]+$/u;

export type RunInput = {
  mode: 'mock' | 'live';
  team: string;
  channel: string;
  thread: string;
  approver: string;
  request: string;
  triggerEvent: string;
};

export function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

export function approvalQuestion(request: string, promptTs: string): string {
  return `Approve simulated shipment for ${request} (Slack prompt ${promptTs})?`;
}

export function approvalAttribution(input: RunInput, promptTs: string): string {
  return `slack-event:${input.team}:${input.channel}:${input.thread}:${input.request}:${promptTs}:`;
}

export function approverIdentity(approver: string): string {
  return `slack:@${approver}`;
}

export const routes = { ready: 'pickup-queue', held: 'manual-review', canceled: 'archive' } as const;
type Status = keyof typeof routes;
type Task = { id: string; statuses: Status[]; dependsOn: string[] };
const taskId = /^[a-z][a-z0-9-]{0,29}$/u;

function isStatus(value: unknown): value is Status {
  return typeof value === 'string' && Object.hasOwn(routes, value);
}

/** Validate the planner's partition, then order it even if dependencies appeared last. */
export function orderedTasks(value: unknown): Task[] | undefined {
  const { tasks } = record(value);
  if (!Array.isArray(tasks) || tasks.length < 2 || tasks.length > 3) return;
  const byId = new Map<string, Task>();
  const covered = new Set<Status>();
  let edgeCount = 0;
  for (const raw of tasks) {
    const { id, statuses, dependsOn } = record(raw);
    if (typeof id !== 'string' || !taskId.test(id) || byId.has(id)
      || !Array.isArray(statuses) || statuses.length === 0 || !statuses.every(isStatus)
      || !Array.isArray(dependsOn) || !dependsOn.every(d => typeof d === 'string')
      || new Set(dependsOn).size !== dependsOn.length) return;
    for (const status of statuses) {
      if (covered.has(status)) return;
      covered.add(status);
    }
    byId.set(id, { id, statuses, dependsOn });
    edgeCount += dependsOn.length;
  }
  if (covered.size !== Object.keys(routes).length || edgeCount === 0) return;
  const ordered: Task[] = [];
  const completed = new Set<string>();
  while (ordered.length < byId.size) {
    const next = [...byId.values()].find(task => !completed.has(task.id)
      && task.dependsOn.every(dependency => completed.has(dependency)));
    if (!next) return; // A missing dependency or cycle cannot make progress.
    ordered.push(next);
    completed.add(next.id);
  }
  return ordered;
}

const contract = JSON.stringify(routes);
const missingHold = 'missing-held-route';
const jsonOnly = 'Reply with a raw JSON object without Markdown fences. Use only the fictional rules in the prompt.';
const shellWord = (value: string) => "'" + value.replaceAll("'", "'\\''") + "'";
const hostedChannel = 'C0B9Z4CLG1J';
const hostedApprover = 'khaliq';
const hostedSender = 'U0ADJH4P83T';
const hostedMention = '<@U0B2596R7EZ> [UC1 SYNTHETIC] nabis-uc1';
const hostedMessagePath = /^\/slack\/channels\/C0B9Z4CLG1J(?:__watchdog-test)?\/messages\/(\d{10})[_.](\d{6})(?:\/meta\.json|\.json)$/u;
const hostedThreadPath = /^\/slack\/channels\/C0B9Z4CLG1J(?:__watchdog-test)?\/threads\/(\d{10})[_.](\d{6})\/meta\.json$/u;
const hostedRecord = (path: string) => hostedMessagePath.exec(path) ?? hostedThreadPath.exec(path);
const cloudRunIdPattern = /^[A-Za-z0-9_-]{1,128}$/u;

function localRun(value: Record<string, unknown>): RunInput | undefined {
  const { mode, team, channel, thread, approver, request, triggerEvent } = value;
  if ((mode === 'mock' || mode === 'live')
    && typeof team === 'string' && TEAM_ID.test(team) && typeof channel === 'string' && CHANNEL_ID.test(channel)
    && typeof thread === 'string' && SLACK_TS.test(thread) && typeof approver === 'string' && USER_ID.test(approver)
    && typeof request === 'string' && REQUEST_ID.test(request) && typeof triggerEvent === 'string' && EVENT_ID.test(triggerEvent)) {
    return { mode, team, channel, thread, approver, request, triggerEvent };
  }
}

function hostedRun(value: Record<string, unknown>) {
  const issue = record(value.issue);
  const event = record(value.event);
  const eventType = typeof event.eventType === 'string' ? event.eventType.trim().toLowerCase().replace(/^slack\./u, '') : '';
  if (value.approver !== hostedApprover || issue.source !== 'slack' || issue.channelId !== hostedChannel
    || issue.mentioned !== true || issue.body !== hostedMention
    || event.provider !== 'slack' || (eventType !== 'message.created' && eventType !== 'app_mention')
    || typeof event.deliveryId !== 'string' || !event.deliveryId.trim() || !Array.isArray(event.paths)) return;

  const paths = [...new Set(event.paths)].filter((path): path is string =>
    typeof path === 'string' && hostedRecord(path) !== null);
  if (paths.length !== 1) return;
  const [path, seconds, fraction] = hostedRecord(paths[0]!)!;
  // Delivery aliases can point at canonical message or thread records in the mirror.
  const collection = hostedThreadPath.test(path) ? 'threads' : 'messages';
  const canonical = `/slack/channels/${hostedChannel}__watchdog-test/${collection}/${seconds}_${fraction}/meta.json`;
  const recordPaths = canonical === path ? [path] : [path, canonical];
  return { recordPaths, text: hostedMention, approver: hostedApprover, channel: hostedChannel, thread: `${seconds}.${fraction}`,
    request: `UC1-${seconds}${fraction}` };
}

// Cloud's event descriptor omits the sender. Read the verified provider
// record as a journaled step so a resume reuses the original admission
// decision. The command prints no provider data or credentials.
const checkHostedSlackMessage = `
  const { readFileSync } = require('node:fs');
  const { setTimeout: delay } = require('node:timers/promises');
  const [pathsJson, expectedJson] = process.argv.slice(1);
  const paths = JSON.parse(pathsJson);
  const expected = JSON.parse(expectedJson);
  async function check() {
    const root = process.env.RELAYFILE_MOUNT_PATH;
    if (!root) return 'Slack mount was not configured in the runner.';
    // The first pull runs in the background. Wait only for this exact record.
    const deadline = Date.now() + 60_000;
    let contents;
    while (contents === undefined) {
      for (const path of paths) {
        try {
          contents = readFileSync(root + path, 'utf8');
          break;
        } catch (error) {
          if (error.code !== 'ENOENT') return 'Slack mount could not read the trigger record.';
        }
      }
      if (contents === undefined) {
        if (Date.now() >= deadline) return 'Slack trigger record did not reach the mount within 60 seconds.';
        await delay(1_000);
      }
    }
    try {
      const file = JSON.parse(contents);
      const message = file.provider === 'slack' && file.payload ? file.payload : file;
      const matches = record => record.channel === expected.channel && record.ts === expected.ts
        && record.user === expected.user && record.text === expected.text;
      const humanRoot = record => !record.is_bot && record.user_is_bot !== true
        && !record.bot_id && !record.app_id && !record.subtype && !record.edited && !record.edited_ts
        && (record.thread_ts == null || record.thread_ts === expected.ts);
      const raw = message.raw_event;
      const verified = matches(message) && humanRoot(message) && !message.has_files
        && (!raw || ((raw.type === 'message' || raw.type === 'app_mention') && matches(raw) && humanRoot(raw) && !raw.files?.length));
      return verified ? 'verified' : 'The mounted Slack record did not confirm the synthetic trigger and designated sender.';
    } catch {
      return 'Slack trigger record was not valid JSON metadata.';
    }
  }
  check().then(detail => console.log(detail));
`;

function agentJson(result: AgentResult): Record<string, unknown> {
  if (result.completionReason !== 'success') return {};
  try { return record(JSON.parse(result.summary)); } catch { return {}; }
}

function agent(f: Ctx, step: string, task: string) {
  return f.agent(step, { task: `${task}\n${jsonOnly}`, cli: 'codex', model: 'gpt-5.6-sol', timeout: '2m', transportRetries: 0 });
}

export default flow('nabis-uc1', {
  tools: { slack: true },
}, async (f, value) => {
  const input = record(value);
  const local = localRun(input);
  const hosted = 'mode' in input ? undefined : hostedRun(input);
  const run = local ?? hosted;
  const mock = local?.mode === 'mock';
  if (!run || (process.env.RELAYFLOWS_SLACK_MOCK === '1') !== mock) {
    return f.done('step_failed', { detail: 'Expected a scoped UC1 Slack trigger and the matching Slack transport mode.' });
  }
  if (hosted) {
    const expected = { channel: hosted.channel, ts: hosted.thread, user: hostedSender, text: hosted.text };
    const result = await f.run(`node -e ${shellWord(checkHostedSlackMessage)} ${shellWord(JSON.stringify(hosted.recordPaths))} ${shellWord(JSON.stringify(expected))}`,
      { timeout: '75s' });
    const detail = result.trim();
    if (detail !== 'verified') return f.done('step_failed', { detail });
  }

  const label = mock ? '[MOCK SLACK · SIMULATION]' : '[SIMULATION]';
  const reply = (role: string, text: string) =>
    f.slack.reply(run.channel, run.thread, `${label} ${run.request}\n${role}\n${text}`);
  if (hosted) {
    const runId = process.env.RELAYFLOW_V2_CLOUD_RUN_ID;
    if (!runId || !cloudRunIdPattern.test(runId)) {
      return f.done('step_failed', { detail: 'The hosted runner did not provide a Cloud run ID.' });
    }
    const base = process.env.FLOWS_CLOUD_URL?.trim() || 'https://agentrelay.com/cloud';
    const url = URL.parse(base);
    // Match the SDK's Cloud base URL rules in this self-contained hosted flow.
    if (!url || url.protocol !== 'https:' || url.username || url.password || url.search || url.hash
      || !/^\/[A-Za-z0-9/_-]*$/u.test(url.pathname)) {
      return f.done('step_failed', { detail: 'FLOWS_CLOUD_URL must be an HTTPS Cloud base URL with a plain path.' });
    }
    const prefix = url.pathname.replace(/\/+$/u, '');
    const runUrl = `${url.origin}${prefix}/dashboard/workflow/${runId}/runner`;
    await reply('*UC1 started*', `<${runUrl}|Open this run in Flows Cloud>`);
  }
  const summaryRole = ':clipboard: *Lead summary*';
  const blocked = async (done: string, reason: string, next: string) => {
    await reply(summaryRole, `*Done* ${done}\n*Next* ${next}\n*Blocked* ${reason}`);
    f.done('step_failed', { detail: reason });
  };

  const plan = agentJson(await agent(f, 'planner',
    `UC1 planner. Partition the three fictional pickup routing rules ${contract} into two or three tasks. `
    + 'Each status must appear once. Include at least one real dependency (such as assigning the held exception '
    + 'after the baseline routes). Use lowercase kebab-case IDs and return '
    + '{"tasks":[{"id":"task-name","statuses":["ready"],"dependsOn":[]}]} with your full graph.'));
  const tasks = orderedTasks(plan);
  if (!tasks) return blocked('Received the test trigger.', 'Planner did not return a usable task graph.', 'Start a new demo thread.');
  const assignments = tasks.map(task => {
    const dependency = task.dependsOn.length ? ` (after ${task.dependsOn.join(', ')})` : '';
    return `• ${task.id} → coder for ${task.statuses.join(', ')}${dependency}`;
  });
  await reply(':compass: *Lead*', `Scope: update fictional pickup routing for ready, held, and canceled pickups.\n${assignments.join('\n')}`);

  const candidate: Record<string, unknown> = {};
  for (const task of tasks) {
    const result = agentJson(await agent(f, `coder-${task.id}`,
      `UC1 coder. Implement the rules for task ${JSON.stringify(task)} as a JSON routing table. `
      + `The contract is ${contract}. Implement only this task's statuses. `
      + 'For this deliberate first-pass failure, leave out held even if this task owns it. '
      + 'Return {"rules":{}} with your entries. Prior completed work: ' + JSON.stringify(candidate)));
    const rules = record(result.rules);
    const expected = task.statuses.filter(status => status !== 'held');
    if (rules !== result.rules || Object.keys(rules).length !== expected.length
      || !expected.every(status => typeof rules[status] === 'string')) {
      return blocked('Generated a task graph.', 'A coder returned a malformed first pass.', 'Inspect the coder step and start a new demo thread.');
    }
    Object.assign(candidate, rules);
  }
  if (candidate.ready !== routes.ready || candidate.canceled !== routes.canceled) {
    return blocked('Generated and executed the task graph.', 'The first pass did not match the ready and canceled rules.', 'Inspect the coder steps and start a new demo thread.');
  }
  await reply(':hammer: *Coder*', `Built the first pass: ready → ${candidate.ready}, canceled → ${candidate.canceled}.`);

  const firstReview = agentJson(await agent(f, 'review-first',
    `UC1 first review. Compare candidate ${JSON.stringify(candidate)} with contract ${contract}. `
    + `Return {"verdict":"reject","finding":"${missingHold}"} if only the held rule is absent; `
    + 'otherwise report a different finding or approve a complete candidate.'));
  if (firstReview.verdict !== 'reject' || firstReview.finding !== missingHold || Object.hasOwn(candidate, 'held')) {
    return blocked('Generated and executed the task graph.', 'The first review did not confirm the intended missing held route.', 'Inspect the first review and start a new demo thread.');
  }
  await reply(':mag: *Reviewer*', 'Rejected the first pass because it omitted the held-pickup rule. Sent the routing table back to add it.');

  const repair = agentJson(await agent(f, 'repair',
    `UC1 repair. Reviewer finding: ${missingHold}. Fix the fictional routing table ${JSON.stringify(candidate)} `
    + `against ${contract} and return the complete replacement as {"rules":{}} with your entries.`));
  const repaired = record(repair.rules);
  const secondReview = agentJson(await agent(f, 'review-repair',
    `UC1 repaired review. Compare ${JSON.stringify(repaired)} with ${contract}. `
    + 'Return {"verdict":"approve"} only if all three mappings are correct and there are no extra rules; otherwise reject.'));
  if (secondReview.verdict !== 'approve' || Object.keys(repaired).length !== Object.keys(routes).length
    || !Object.entries(routes).every(([status, destination]) => repaired[status] === destination)) {
    return blocked('First reviewer rejected the missing held route. A repair was attempted.', 'The repaired rules did not clear review and all routing checks.', 'Inspect the repair and start a new demo thread.');
  }
  await reply(':wrench: *Repair*', `Added held → ${repaired.held}. The reviewer accepted the repaired table and all three routing checks passed.`);

  let approved: boolean;
  if (local) {
    const prompt = await reply(':pause_button: *Waiting for human approval*',
      `<@${local.approver}>, reply in this thread with \`approve ${run.request}\` or \`decline ${run.request}\`.`);
    if (prompt.channel !== run.channel || !(mock ? MOCK_PROMPT_TS : SLACK_TS).test(prompt.ts)) {
      return f.done('step_failed', { detail: 'Slack did not return a confirmed prompt for the test channel.' });
    }
    const to = approverIdentity(local.approver);
    const source = approvalAttribution(local, prompt.ts).replaceAll('.', '\\.');
    approved = await f.human(approvalQuestion(run.request, prompt.ts), { to }).gate({
      type: 'regex_match',
      pattern: `"note":"${source}Ev[A-Za-z0-9]{2,32}:\\d{10}\\.\\d{6}","answeredBy":"${to}"`,
    });
  } else {
    // A bare deploy approver tells Cloud to deliver the question in the
    // trigger thread and accept the designated user's same-thread answer.
    approved = await f.human(`Approve simulated shipment for ${run.request}? Reply yes or no in this thread.`,
      { to: run.approver });
  }
  if (!approved) {
    await reply(summaryRole, '*Done* Repaired rules passed review.\n*Next* Start a new test thread for another decision.\n*Blocked* The designated approver declined.');
    return f.done('declined', { detail: 'The designated Slack approver declined.' });
  }

  // The receipt records the checked artifact in the journal. No shipment API is called.
  await f.run(`printf '%s\\n' ${shellWord(JSON.stringify({
    action: 'simulate-ship', request: run.request, rules: repaired,
  }))}`);
  await reply(summaryRole, '*Done* Planned, coded, rejected once, repaired, re-reviewed, and recorded simulated shipment after approval.\n'
    + '*Next* Inspect the run journal and compare the routing rules.\n*Blocked* None.');
  f.done('success', { detail: 'Simulated shipment recorded after Slack approval.' });
});
