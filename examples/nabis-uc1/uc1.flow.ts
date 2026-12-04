import { flow, type AgentResult, type Ctx } from '@relayflows/surface';
import {
  approvalAttribution, approvalQuestion, approverIdentity, CHANNEL_ID, EVENT_ID, MOCK_PROMPT_TS,
  orderedTasks, record, REQUEST_ID, routes, SLACK_TS, TEAM_ID, USER_ID, type RunInput,
} from './contracts.ts';

const contract = JSON.stringify(routes);
const missingHold = 'missing-held-route';
const jsonOnly = 'Reply with a raw JSON object without Markdown fences. Use only the fictional rules in the prompt.';
const shellWord = (value: string) => "'" + value.replaceAll("'", "'\\''") + "'";

function agentJson(result: AgentResult): Record<string, unknown> {
  if (result.completionReason !== 'success') return {};
  try { return record(JSON.parse(result.summary)); } catch { return {}; }
}

function agent(f: Ctx, step: string, task: string) {
  return f.agent(step, { task: `${task}\n${jsonOnly}`, cli: 'codex', model: 'gpt-5.6-sol', timeout: '2m', transportRetries: 0 });
}

export default flow<RunInput>('nabis-uc1', { tools: { slack: true } }, async (f, input) => {
  if (!input || !TEAM_ID.test(input.team) || !CHANNEL_ID.test(input.channel) || !USER_ID.test(input.approver)
    || !SLACK_TS.test(input.thread) || !REQUEST_ID.test(input.request) || !EVENT_ID.test(input.triggerEvent)
    || !['mock', 'live'].includes(input.mode)
    || (process.env.RELAYFLOWS_SLACK_MOCK === '1') !== (input.mode === 'mock')) {
    return f.done('step_failed', { detail: 'Expected a scoped UC1 Slack trigger and the matching Slack transport mode.' });
  }

  const label = input.mode === 'mock' ? '[MOCK SLACK · SIMULATION]' : '[SIMULATION]';
  const reply = (role: string, text: string) =>
    f.slack.reply(input.channel, input.thread, `${label} ${input.request}\n${role}\n${text}`);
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

  const prompt = await reply(':pause_button: *Waiting for human approval*',
    `<@${input.approver}>, reply in this thread with \`approve ${input.request}\` or \`decline ${input.request}\`.`);
  if (prompt.channel !== input.channel || !(input.mode === 'mock' ? MOCK_PROMPT_TS : SLACK_TS).test(prompt.ts)) {
    return f.done('step_failed', { detail: 'Slack did not return a confirmed prompt for the test channel.' });
  }
  const to = approverIdentity(input.approver);
  const source = approvalAttribution(input, prompt.ts).replaceAll('.', '\\.');
  const approved = await f.human(approvalQuestion(input.request, prompt.ts), { to }).gate({
    type: 'regex_match',
    pattern: `"note":"${source}Ev[A-Za-z0-9]{2,32}:\\d{10}\\.\\d{6}","answeredBy":"${to}"`,
  });
  if (!approved) {
    await reply(summaryRole, '*Done* Repaired rules passed review.\n*Next* Start a new test thread for another decision.\n*Blocked* The designated approver declined.');
    return f.done('declined', { detail: 'The designated Slack approver declined.' });
  }

  // The receipt records the checked artifact in the journal. No shipment API is called.
  await f.run(`printf '%s\\n' ${shellWord(JSON.stringify({
    action: 'simulate-ship', request: input.request, rules: repaired,
  }))}`);
  await reply(summaryRole, '*Done* Planned, coded, rejected once, repaired, re-reviewed, and recorded simulated shipment after approval.\n'
    + '*Next* Inspect the run journal and compare the routing rules.\n*Blocked* None.');
  f.done('success', { detail: 'Simulated shipment recorded after Slack approval.' });
});
