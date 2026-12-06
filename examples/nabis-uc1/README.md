# Nabis UC1 — pickup routing demo

A Slack message starts a run for a fictional pickup-routing change. A planner
generates a task graph at runtime. Coders run in dependency order and produce a
JSON rule table. The demo asks the coders to omit the held-pickup rule on the
first pass. A reviewer rejects that omission, a repair agent adds the rule, and
a second review and deterministic routing checks must both pass.

The thread shows the lead's assignments, the first coder build, the reviewer's
send-back, the repair, the approval pause, and the lead's summary. Flows
posts the approval prompt in the originating thread and parks on
`f.human`. A verified reply from the designated user must match the
workspace, channel, thread, and open wait. The local bridge also checks the run reference. Approval records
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
node --test examples/nabis-uc1/*.test.mjs
```

The first verification uses mock Codex and mock Slack. It checks approval,
decline, duplicate delivery, competing decisions, wrong workspace or channel,
wrong approver or thread, stale approval, and bot replies. The second runs
signed-in Codex with `gpt-5.6-sol` and keeps Slack mocked. Both modes start
the real local daemon and exercise `flows run`, `flows answer`, and
`flows resume` with Cloud reporting and Observer disabled. They check the
journal before and after approval and print redacted JSON receipts for the
six threaded replies and the approval. The shim runs Codex in a separate,
read-only working directory with shell, delegated agents, apps, plugins, hooks,
and web search disabled. See the recorded
[mock-agent run](verification/mock-agent-mock-slack.json) and
[real-agent run](verification/real-agent-mock-slack.json) for the original
two-reply demonstration.

The real-agent verifier passed on Node 26.8.1 with `gpt-5.6-sol`. To send the
two mock Slack callbacks individually, use the team and channel from the
fixture, approver `UAPPROVER1`, and a fresh state directory.

```sh
export UC1_SLACK_MODE=mock
export UC1_SLACK_TEAM=TUC1DEMO UC1_SLACK_CHANNEL=CUC1DEMO UC1_SLACK_APPROVER=UAPPROVER1
export UC1_STATE_DIR="$(mktemp -d)"
node examples/nabis-uc1/slack-event.mjs examples/nabis-uc1/fixtures/mention.json
cp examples/nabis-uc1/fixtures/approve.json "$UC1_STATE_DIR/approve.json"
node examples/nabis-uc1/slack-event.mjs "$UC1_STATE_DIR/approve.json"
```

The mock-agent verification passed on Node 22.23.3. It also resumed approval
successfully after stopping the local daemon while the run was parked.
The [SDK regression receipt](verification/helper-resume-regression.txt)
shows the failure without the helper replay fix and the pass with it restored.

## Hosted Slack recording

This path uses the Cloud workspace's existing Slack connection. The hosted
runner supplies the Relayfile mount for `f.slack.reply`. The first-line
`// @relayfile-slack-channel C0B9Z4CLG1J` directive tells Cloud to mount only
the authenticated `#watchdog-test` channel, including when approval resumes. Connect the
`AgentWorkforce/flows` repository and Codex/OpenAI account in the same Cloud
workspace, and sign in to the Flows CLI. The Slack approver handle for this
demo is `khaliq`.

After deployment is authorized, deploy the self-contained source:

```sh
node packages/sdk/dist/cli.js deploy examples/nabis-uc1/uc1.flow.ts \
  --repo AgentWorkforce/flows \
  --on 'slack:channel=C0B9Z4CLG1J,mentioned=true,contains=[UC1 SYNTHETIC] nabis-uc1' \
  --approver khaliq --agents codex --name nabis-uc1 --no-connect
```

In **#watchdog-test** (`C0B9Z4CLG1J`), select **Agent Relay** from Slack's mention
picker, then append ` [UC1 SYNTHETIC] nabis-uc1` immediately after the
mention. Send `@Agent Relay [UC1 SYNTHETIC] nabis-uc1` as a new top-level message.
Cloud filters the channel, the mention and the command. UC1 checks the exact
message text and the sender in the mounted Slack record before starting any
agents or replies. On a cold start, UC1 waits up to 60 seconds for the
trigger's record to appear in the mirror. The first threaded reply links to
the live run in Flows Cloud, followed by the role updates. Cloud posts the
`f.human` question in the same thread.
The designated operator replies `yes` or `no` to resume. Inspect the linked
run in the Cloud dashboard. Cloud may add its own acknowledgement and
terminal receipt alongside the demo's role updates.

The hosted test exercises the input and mounted-record checks and approval
branches using local fixtures.

## Local recording from a real Slack mention

### One-time setup

1. Build the checkout, sign in to the real Codex CLI on `PATH`, and set
   `RELAYFLOWD_BIN` if using a separate native build. Sign in with
   `agent-relay cloud login` for the Cloud dashboard. For the Observer link,
   use the approved active Agent Relay workspace or configure
   `RELAYCAST_WORKSPACE_KEY` in the local environment. Keep
   `FLOWS_NO_OBSERVER` unset for the recording.
2. In the approved Slack workspace, enable Socket Mode on the demo app.
   Load its app-level `xapp-` token with `connections:write` into
   `UC1_SLACK_APP_TOKEN` in the operator's shell. Subscribe the bot to
   `app_mention` and `message.channels` with `app_mentions:read` and
   `channels:history`. Install the app and invite it to **#watchdog-test**
   (`C0B9Z4CLG1J`).
   [Socket Mode setup](https://docs.slack.dev/apis/events-api/using-socket-mode/)
3. Use an existing approved Relayfile writeback connection with access to the
   same channel and `chat:write` for its Slack bot. Point
   `RELAYFILE_MOUNT_PATH` at the root containing `slack/`. Keep that mount
   running with writeback enabled while recording. The listener uses the app
   token for ingress and Relayfile for replies. It has no `SLACK_BOT_TOKEN`
   setting.
4. Set `UC1_SLACK_TEAM` to the approved Slack workspace ID,
   `UC1_SLACK_BOT_USER` to the demo app's bot user ID (the ID inside the
   mention), and `UC1_SLACK_APPROVER` to the human Slack user ID who posts
   both the trigger and the decision. Set `UC1_STATE_DIR` to a fresh private
   directory, for example with `export UC1_STATE_DIR="$(mktemp -d)"`. Keep
   that path for the whole recording.

### Run the recording

From the built repository root, launch the listener and leave its terminal open:

```sh
node examples/nabis-uc1/slack-listen.mjs
```

The listener hands verified callbacks to `slack-event.mjs`. The bridge invokes
the Flows CLI built by this checkout:

```text
flows run --local-agent --cloud-mirror --json --data-dir <journal> <flow> --input <scoped-flow-input-json>
flows answer --json --data-dir <journal> <run-id> <wait-id> <yes-or-no> --by slack:@<user-id> --note <event-receipt>
flows resume --local-agent --cloud-mirror --json --data-dir <journal> <run-id>
```

1. Wait for the listening message. As the designated human, select the actual
   app in Slack's mention picker and post `@YourSlackApp nabis-uc1` as a new
   message in **#watchdog-test**. Socket Mode delivers the authenticated
   callback to the listener, which filters it and passes it to
   `slack-event.mjs`. The bridge starts the real Codex flow and all
   writebacks go to the originating thread.
2. Leave the approval pause visible for the recording. When ready, reply
   `approve UC1-…` or `decline UC1-…` as the designated human in that
   thread, using the reference from the prompt. The listener forwards the
   scoped `message` event to the bridge, which checks the journaled gate.
3. Inspect the lead's **Done / Next / Blocked** reply. Save the terminal's
   `runId` and `humanWait.waitId` if you need the local receipts. Stop the
   listener with Ctrl-C after the summary.

The listener saves accepted callbacks under `UC1_STATE_DIR/inbox` before
acknowledging them to Slack. If a flow command fails twice, correct the issue
and start the listener again with the same state directory. It replays the
original callback, including an approval that reached the journal but whose
resume failed.

### Follow the run

The terminal prints `Observer: https://agentrelay.com/observer?key=ot_live_<redacted>`
when the run's Observer link is ready. Open it locally to see the live step
progress and approval pause. Keep the keyed link out of Relay messages,
Slack replies, and recordings.

The terminal also prints `Dashboard: <cloud-base>/dashboard/workflow/<cloud-run-id>/runner`
after Cloud registers the run. Open the dashboard to follow the run graph,
agent handoffs, step transcripts, Slack effects, and approval outcome. The
Cloud dashboard links the parked attempt to the resumed attempt. The local
journal retains the same run ID throughout, including the approval and the
final summary.

```sh
node packages/sdk/dist/cli.js status --json --data-dir "$UC1_STATE_DIR/journal" '<run-id>'
```

The live procedure runs real Codex agents for a fictional routing task and
records only a simulated shipment. Delivery through the approved Slack
connection remains unverified. For a separate authenticated event source,
the one-shot bridge accepts a private verified callback file or `-` for
stdin. Set `UC1_SLACK_MODE=live` and `UC1_SLACK_CHANNEL` explicitly for that
path. The Socket Mode listener sets them for you.
