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
