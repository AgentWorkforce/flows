# Build a Slack task with Flows

The hosted flow turns a synthetic Slack task into a JSON rule table. Codex scopes
and assigns the work, builds the table, and independently reviews it. A failed
review goes back for one repair and fresh review. The thread shows each handoff
and the dashboard link. The designated user approves the artifact through the
native Flows human gate. The lead posts the result with done, next and blocked.

## Configure and deploy

Use a workspace with Agent Relay's Slack connection, access to the flow
repository and Codex credentials. The pilot source pins the test channel, its
Relayfile root, the Agent Relay bot user ID, and the submitting user's Slack ID
and approver handle. For another workspace, update the `pilot` values from its
approved Slack identities and the exact channel directory. Use its connected
repository, channel and approver in the deployment command.

From the reviewed checkout, deploy to the selected workspace:

```sh
flows deploy examples/slack-task-flow/task.flow.ts \
  --repo AgentWorkforce/flows \
  --on 'slack:channel=C0B9Z4CLG1J,contains=<@U0B2596R7EZ> [FLOW TASK]' \
  --approver khaliq --agents codex --name slack-task-flow --no-connect --json
flows deployments --json
```

This uses Cloud's existing Slack connection for ingress, threaded writeback and
approval. The `contains` filter matches the raw Slack bot mention and task
prefix. For another workspace, substitute its bot user ID in both the filter
and the source. The source reads the trigger metadata by exact path. Cloud still
initializes its Slack mirror before executing the flow. If a run fails during
bootstrap, capture the run ID and error from the hosted dashboard before retrying.

Use this pilot with the designated tester and fictional rule tables. The flow
turns the supported task syntax into typed subject, rule and draft data before
passing it to Codex. The hosted Codex agent adapter does not provide per-step
tool isolation. Keep this deployment available only to trusted operators.

## Run the pilot

As the designated user, select **Agent Relay** from Slack's mention picker and
post either line as a new top-level message in **#watchdog-test**. Each run starts
from one message.

1. First-pass review

   `@Agent Relay [FLOW TASK] Build a JSON rule table for fictional lantern returns: intact routes to shelf, cracked routes to repair, and recalled routes to quarantine.`

2. Reviewer send-back

   `@Agent Relay [FLOW TASK] Build a JSON rule table for fictional seed samples. Final rules: dry routes to storage, damp routes to drying, and spoiled routes to compost. Submit this supplied first build unchanged to the reviewer: {"dry":"storage","damp":"storage"}. After review, correct any issues.`

Open **Open this run in Flows Cloud** from the thread to follow the run.
The second task supplies a deliberately incomplete draft so the reviewer can
identify actual errors and the repair can produce a corrected artifact.
At the approval pause, reply `yes` (approve) or `no` (decline) in that same thread.
The accepted JSON is delivered in the Lead summary after approval. No external
shipment or change to a source repository is part of either task.

Record the trigger permalink, run ID and dashboard URL, reviewer verdict, human
decision, and final status for each run. The run ID is also accepted by
`flows status --cloud <run-id>`.
