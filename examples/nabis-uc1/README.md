# Nabis UC1 — pickup routing demo

A Slack mention starts a run for a fictional pickup-routing change. A planner
generates a task graph at runtime. Coders run in dependency order and produce a
JSON rule table. The demo asks the coders to omit the held-pickup rule on the
first pass. A reviewer rejects that omission, a repair agent adds the rule, and
a second review and deterministic routing checks must both pass.

Flows writes the approval prompt into the originating Slack thread and parks
on `f.human`. A verified reply from the designated user must match the
workspace, channel, thread, run reference, and open wait. Approval records
the repaired table as a simulated shipment in the local journal. Decline
closes the run without a shipment record. Both paths reply in the same thread
with **Done**, **Next**, and **Blocked**.

## Build from the checkout

Use Node 22.18 or later, Bun, npm, and Rust. From the repository root:

```sh
(cd packages/surface && bun install --frozen-lockfile --ignore-scripts && bun run build)
npm ci --prefix packages/sdk --ignore-scripts
npm install ./packages/surface --prefix packages/sdk --no-save --ignore-scripts
npm run build --prefix packages/sdk
mkdir -p node_modules/@relayflows
ln -sfn ../../packages/sdk/node_modules/@relayflows/surface node_modules/@relayflows/surface
(cd kernel && cargo build --locked -p relayflowd)
export RELAYFLOWD_BIN="$PWD/kernel/target/debug/relayflowd"
```

If the daemon was built under a separate Cargo target directory, set
`RELAYFLOWD_BIN` to that binary instead.

## Reproduce the recorded run

```sh
RELAYFLOWS_SLACK_MOCK=1 node packages/sdk/dist/cli.js check --json examples/nabis-uc1/uc1.flow.ts
npm run typecheck:examples --prefix packages/surface
node examples/nabis-uc1/verify.mjs
node examples/nabis-uc1/verify.mjs --real-agent
```

The first verification uses mock Codex and mock Slack. It checks approval,
decline, duplicate delivery, competing decisions, wrong workspace or channel,
wrong approver or thread, stale approval, and bot replies. The second runs
signed-in Codex with `gpt-6-astra` and keeps Slack mocked. Both modes start
the real local daemon, check the journal before and after approval, and print
redacted JSON receipts from the journal. The shim runs Codex in a separate,
read-only working directory with shell, delegated agents, apps, plugins, hooks,
and web search disabled. See the recorded
[mock-agent run](verification/mock-agent-mock-slack.json) and
[real-agent run](verification/real-agent-mock-slack.json).

The real-agent receipt was captured on Node 26.8.1. The following two commands
were used with `UC1_SLACK_MODE=mock`, the team and channel from the fixture,
approver `UAPPROVER1`, and a fresh state directory. The checked-in approval
fixture reproduces the mock Slack reply.

```sh
export UC1_SLACK_MODE=mock
export UC1_SLACK_TEAM=TUC1DEMO UC1_SLACK_CHANNEL=CUC1DEMO UC1_SLACK_APPROVER=UAPPROVER1
export UC1_STATE_DIR="$(mktemp -d)"
node examples/nabis-uc1/slack-event.mjs examples/nabis-uc1/fixtures/mention.json
cp examples/nabis-uc1/fixtures/approve.json "$UC1_STATE_DIR/approve.json"
node examples/nabis-uc1/slack-event.mjs "$UC1_STATE_DIR/approve.json"
```

The mock-agent verification passed on Node 22.23.3. Later real-agent reruns
on Node 22 and Node 26 received Codex provider rate limits before completing.
A separate mock run also resumed approval successfully after stopping the
local daemon while the run was parked.
The [SDK regression receipt](verification/helper-resume-regression.txt)
shows the failure without the helper replay fix and the pass with it restored.

The checkout's signed-in CLI can report regular `flows run` and `flows resume`
invocations to Cloud even when `FLOWS_CLOUD_MIRROR=0`. Use the event bridge
below. It calls the same local SDK lifecycle directly with no mirroring or
observer registration.

## Use the approved test channel

This path expects an existing Relayfile Slack writeback mount and an existing
trusted event source that has authenticated the Slack callback. The bridge
is a local event consumer. The source hands it a JSON file containing the
callback's `type`, `team_id`, `event_id`, and inner `event`, as in
[the mock mention](fixtures/mention.json). Run the bridge as the operator
account and keep the event input and state directory private to that account
and the trusted producer. Slack identities come from the verified event
fields.

Set these for the approved workspace, channel and approver. Use a fresh state
directory for the demo, and keep its path for subsequent events.

```sh
export UC1_SLACK_MODE=live
export UC1_SLACK_TEAM='<approved-workspace-id>'
export UC1_SLACK_CHANNEL='<approved-test-channel-id>'
export UC1_SLACK_APPROVER='<designated-user-id>'
export RELAYFILE_MOUNT_PATH='<existing-approved-mount>'
export UC1_STATE_DIR="$(mktemp -d)"
node examples/nabis-uc1/slack-event.mjs /path/to/verified-slack-event.json
```

1. In the approved channel, send a top-level `@YourSlackApp nabis-uc1` mention.
   The trusted source passes the `app_mention` callback to the bridge. Exit
   code 3 and a `parked` receipt mean the workflow posted its approval prompt
   and is waiting. Save the printed `runId` and `humanWait.waitId`.
2. The designated user replies `approve UC1-…` or `decline UC1-…` in the
   original thread using the reference in the prompt. The source passes the
   corresponding unedited Slack `message` callback to the same command and
   state directory. Exit 75 means the source should retry the same event
   because the park has yet to be recorded.
3. Inspect the thread summary and the local journal. A successful simulation
   records one shipment receipt and a confirmed reply. A decline records the
   decision and a blocked summary.

```sh
node packages/sdk/dist/cli.js status --json --data-dir "$UC1_STATE_DIR/journal" '<run-id>'
```

The bridge accepts a fixed demo command and supplies a fictional routing task
to the agents. The Slack connection supplies trigger and approval metadata.
All shipping is simulated. Live Slack delivery remains unverified pending the
approved workspace, test channel, designated approver, and trusted inbound
event source.
