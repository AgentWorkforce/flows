# Slack requests, local flow execution

A small local listener watches a Relayfile Slack mount and starts an existing
`.flow.ts` with `flows run --local-agent`. The example reads synthetic local data,
runs a locally installed agent CLI, and replies in the original Slack thread.
There is no hosted flow deployment or cloud-to-local job handoff.

```
Slack → Relayfile integration → mount on your machine → local listener
                                                    → local query + agent CLI
Slack thread ← Relayfile writeback ← explicit summary
```

The listener and flow journal live on the machine. Hosted Relayfile still handles
Slack integration messages and writeback. The agent CLI may call its configured
model provider: local execution does not mean offline inference or zero data
egress. This demo gives the model a synthetic aggregate only. Use an approved
model and choose explicitly which production data it may see and which summary
may be posted to Slack.

## Set up

Use Node 22+ and an authenticated local Codex CLI. The demo pins `gpt-6-sol`;
change `cli` and `model` in `data-request.flow.ts` to the agent you already run.

```sh
cd examples/local-slack-flow
npm ci

# Keep this directory SEPARATE from your code, database files and run state.
export RELAYFILE_MOUNT_PATH="$HOME/.local/share/local-slack-example/mount"

# If you already have a Slack-connected workspace, reuse it. Otherwise:
npx relayfile@0.10.79 setup --provider slack --skip-mount
# Note the workspace ID printed by setup; substitute it below.
npx relayfile@0.10.79 mount YOUR_WORKSPACE_ID "$RELAYFILE_MOUNT_PATH" \
  --provider slack --full-pull-min-interval 30s --background

ls "$RELAYFILE_MOUNT_PATH/slack/channels"
```

Select the actual directory segment from that listing. Current segments look like
`C0123456789__test-channel`; older bare channel IDs also work. Invite the connected
Slack app to the channel, especially for private channels. Wait for the mount's
initial sync to complete. The periodic tree audit supplements event delivery;
this example polls local files once per second, so it is not an instant-delivery
promise.

```sh
export SLACK_CHANNEL_SEGMENT='C0123456789__test-channel'
# Copy your Slack member ID from your profile. Add others with commas.
export SLACK_ALLOWED_USERS='U0123456789'
export LOCAL_SLACK_STATE="$HOME/.local/share/local-slack-example/listener-state"
npm start
```

After `listener_ready`, send a new top-level message in that channel:

```
@Agent Relay local-data-request: synthetic total
```

A plain `local-data-request: synthetic total` also works. The prefix is an
explicit opt-in; other channel chatter, bot messages, thread replies, edits,
messages from other users, and messages older than the first startup are ignored.
Keep the listener running (and the machine awake). Stop with Ctrl+C and restart
with the same environment and state directory.

The expected reply is `3 synthetic rows; total 42. Local agent completed.` with
the request ID. Check `<LOCAL_SLACK_STATE>/<request-id>/result.json` for the actual
run outcome. A queued write alone is not a successful Slack delivery.

## Adapt Brian's existing flow

Replace the demo body in `data-request.flow.ts` with the existing local data
request logic. The incoming text is `input.request`; the return destination is
`input.channelSegment` + `input.threadTs`. The demo intentionally runs one fixed
query and never interprets Slack text as a shell command or SQL. Only the explicit
summary passed to `f.slack.reply` is sent back to Slack.

The listener uses an isolated `AGENT_RELAY_HOME`, removes `FLOWS_CLOUD_TOKEN`, sets
`FLOWS_CLOUD_MIRROR=0`, and passes `--no-observer-link`. This matters with published
Flows 3.0.0, which can mirror a signed-in local run despite the absence of
`--cloud-mirror`. Do not add a Cloud login to its `no-cloud-auth` directory.
The local Codex login remains in its own usual configuration directory.

## Duplicates and failures

Each channel/message pair has a stable request ID and an exclusive, durable
admission file written before execution. The same message cannot launch twice,
even through the messages/threads aliases, concurrent listeners or a restart.
Existing eligible messages received while the listener is stopped are picked up
when it resumes. This is a small POC bridge, not a distributed job scheduler.

A failed or interrupted admission remains blocked for manual inspection. Inspect
`result.json`, `stderr.log`, `exit.json`, and the local `journal` directory before
resuming the recorded run. Never delete the admission file and blindly re-run a
request whose effects may have started. `f.human` automation is outside this
example; an existing flow that parks needs its normal explicit answer/resume.

```sh
npm test
```
