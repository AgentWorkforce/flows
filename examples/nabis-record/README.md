# Internal synthetic recording runbook

Owner: `nabis-demo-record` on Finn-Mac-Mini. Branch: `demo/nabis-record`.
Deadline: 2026-12-02 17:00 UTC. Reserved preparation slot: 07:00–09:00 UTC.
Internal review only; this is not approved for prospect distribution.

## Recording contract

Use fictional people and `.example` domains only. Show **SYNTHETIC DEMO** at
the opening and final summary. Label every mocked integration, model response,
handoff, and human answer on screen. A local mock receipt proves neither Slack
delivery nor hosted execution. Keep model planning, authored routing, and human
decisions visibly distinct.

The live Slack take is conditional on an explicitly approved workspace/channel
ID, a working channel-scoped mount, and delivery receipts. A channel named
`test` in a sample is not authorization to post there. Never send to a prospect,
use a customer workspace, connect new credentials, change IAM, deploy, merge,
or enable Cloud mirroring for this recording.

## Source manifest

| Item | Pin / status |
| --- | --- |
| Recording base | `AgentWorkforce/flows@fa65e6820a361dba12837eb19799a817f164f1d4` |
| Flow owner | `AgentWorkforce/flows@70f329dfbfcd16ce651ab676bd0b5bd17a36ef21`, `demo/nabis-flow/uc1`, [PR #718](https://github.com/AgentWorkforce/flows/pull/718); review/CI pending when inspected |
| Intake owner | `AgentWorkforce/relay@89547eac169d3833d2db6c9cac298fe2b649d2d0`, `demo/nabis-intake`, [held PR #2343](https://github.com/AgentWorkforce/relay/pull/2343) |
| Approved test Slack workspace/channel ID | Not supplied; live take blocked |
| Hosted deployment/runtime pin | Not inspected; no hosted availability claim |

Do not substitute an installed `flows` executable for the pinned checkout.
The machine's `/opt/homebrew/bin/flows --version` refused the invocation and
printed an older command surface. Record package versions and exact source SHA
of every dependency used in a take.
Both wrappers refuse staged or unstaged tracked source changes before importing
or running checkout code. Ignored build/dependency files are allowed. The
recorded source trees were clean; their captures predate this automated guard.
Run its regression check with `node --test examples/nabis-record/pinned-checkout.test.mjs`.

## Setup and preflight

1. Start in the isolated worktree derived from the existing approved checkout:
   `/Users/khaliqgant/Projects/AgentWorkforce/flows-wt/nabis-record`.
   Capture `git status --short --branch` and `git rev-parse HEAD`.
2. Obtain both owner manifests: source commit, script path, input fixture,
   literal check/run commands, expected terminal states, and known limits.
   Inspect the exact commit; do not describe a proposed branch as shipped.
3. Use a dedicated local data directory and credential-free process environment
   for offline rehearsal. Disable observer creation and Cloud reporting; remove
   inherited Cloud, Slack, Relaycast and Relayfile credentials from that process.
   Set `AGENT_RELAY_HOME` to a new directory containing no Cloud login (the
   source reads `<AGENT_RELAY_HOME>/cloud-auth.json`). Setting
   `FLOWS_CLOUD_MIRROR=0` alone is insufficient in this checkout: the CLI also
   attempts a dashboard registration using an existing login.
4. Set `RELAYFLOWS_SLACK_MOCK=1` for local rehearsal. Source docs specify mocked
   Slack receipts under `<data-dir>/mock-writeback/slack/` with `mock-` timestamps.
   Capture those receipts, clearly labeled MOCK. Do not turn a mock run into a
   live send by silently removing this flag.
5. For a live take, first write the approved workspace/channel IDs and approver
   into the private take manifest. Confirm the connected bot can post there,
   inspect the actual write contract, and capture the resulting receipt and
   matching test-channel thread. Do not capture unrelated Slack history.
6. Start capture with only the synthetic demo view visible. Close notifications;
   exclude account menus, login files, environment dumps and credential-bearing
   observer URLs. Do not record the whole desktop unless its contents are known.

## Two-take sequence

The table is the intended full sequence; each take identifies the subset its
source actually implements. Both recordings use fixtures; live Slack remains held.

| Beat | Operator action | Evidence to show |
| --- | --- | --- |
| Opening | State the fictional goal, execution location and mock labels | Pinned flow/fixture and synthetic banner |
| Intake | Paste the exact approved prompt in the test thread, or labeled local mock | Captured prompt, input fields and run ID |
| Plan | Let the agent interpret the input within its assigned task | Actual model output if live; label scripted fixture output |
| Handoff | Show specialist assignment with its input and expected artifact | Named sender/recipient and artifact reference |
| Send-back | Supply the intentional defect from the fixture | Specific failed check/reviewer finding and requested correction |
| Repair | Show the corrected artifact and passing check | Before/after evidence; bounded authored repair path |
| Human pause | Stop at the declared approval boundary | Pending question, intended decision-maker and no final action |
| Answer | Human explicitly answers the open question | Actual recorded answer, or labeled synthetic answer in mock mode |
| Finish | Show the final summary and completion state | Artifacts, unresolved items, action withheld/performed and location |

Pause visibly for at least five seconds at the human gate. The narrator must
say what decision is waiting and why. Do not narrate a timeout, a printed
question, or an automatic `yes` as a real human approval. If Slack answer
routing is unverified, demonstrate a supported local answer path and label it;
do not imply in-thread routing was proven.

### UC1 — pickup routing, intentional rejection and durable wait

Pinned source: [UC1 README at 70f329df](https://github.com/AgentWorkforce/flows/blob/70f329dfbfcd16ce651ab676bd0b5bd17a36ef21/examples/nabis-uc1/README.md).
This is an unmerged demo revision, not a shipped/deployed feature claim.
Use a separate detached worktree from the existing `flows` checkout. Build
the pinned surface, SDK and daemon using the owner's setup commands. On Finn,
Cargo is `/Users/khaliqgant/.cargo/bin/cargo` and the built daemon is
`<uc1-checkout>/kernel/target/debug/relayflowd`. Do not reuse the machine's
unidentified installed Flows executable. The fixture path needs no model login.

```sh
node examples/nabis-record/rehearse-flow.mjs \
  /Users/khaliqgant/Projects/AgentWorkforce/flows-wt/nabis-uc1-source \
  /Users/khaliqgant/Projects/AgentWorkforce/flows-wt/nabis-record-artifacts/uc1/take
```

The wrapper checks the exact source pin, runs `examples/nabis-uc1/verify.mjs`,
then records a separate take through the local event bridge. Its subprocesses
inherit only the explicit fixture scope, executable path and pinned daemon
location. The bridge uses the SDK lifecycle directly; it creates no observer
or Cloud mirror. The verifier also checks that its Cloud mirror ledger is absent.
On macOS the wrapper resolves source/output paths physically and sets
`TMPDIR` to the physical `/tmp` path (`/private/tmp`). The initial clean-env
attempt used `/tmp` and failed daemon attachment; its captured failure is in
`evidence/uc1/initial-failure/`. The successful take uses the same source pin
with that environment correction. No demo source patch was applied.

1. Show `[SYNTHETIC]` and the fixture mention `<@UBOTDEMO> nabis-uc1`.
   `TUC1DEMO`, `CUC1DEMO`, `UFIXTURE1` and `UAPPROVER1` are fictional IDs.
   A future live take uses `@YourSlackApp nabis-uc1` in the approved test channel.
2. Show the planner's JSON task graph and coder execution order. The mock
   planner returns `baseline → exceptions`. The authored script defines the
   planner/coder/reviewer/repair roles; task graph content comes from a runtime
   response. In this recording that response is a fixed model fixture.
3. Show the intentional defect: first-pass coders omit the `held` route.
   The reviewer returns `reject / missing-held-route`. Show the repair table:
   `ready → pickup-queue`, `held → manual-review`, `canceled → archive`.
4. Show the second reviewer approving and the deterministic exact-table checks
   passing. These conditions are scripted gates; the live-agent mode would
   produce candidate values at runtime. This recording uses mock agents.
5. Show the actual local journal's open `f.human` wait, run ID and question.
   Hold it for five seconds while no simulated shipment step exists. Narrate:
   **“The workflow is parked. A designated approver must decide before the
   simulated shipment. This take will use a synthetic fixture answer.”**
6. Apply the fixture reply `approve <request-from-this-run>` to the bridge.
   Show the journaled `slack:@UAPPROVER1` fixture attribution and the resumed
   `simulate-ship` receipt. No shipment API is invoked. This proves the local
   wait/answer path with a synthetic actor, not a human's actual approval.
7. Show the mock Slack summary in the same fixture thread: **Done**, **Next**,
   **Blocked**. The verifier separately covers decline with no simulated ship,
   duplicate delivery, competing decisions, wrong scope/actor/thread, stale and
   bot replies, and approval after stopping/restarting its own daemon.
8. Stop the take's own daemon, verify its PID exited, and retain its synthetic
   journal directory for review. Do not stop any shared daemon or integration.

The live bridge expects an existing trusted producer to authenticate Slack
callbacks. The bridge itself is a local consumer, not an HTTP endpoint that
verifies Slack signatures. Workspace/channel/approver IDs alone do not provide
that ingress. Keep live posts held until the approved sender and channel,
authenticated ingress, and existing writeback mount are all identified.

UC1's `terminal.cast` is a terminal recording of the local fixture take, with
an actual durable wait during the visible pause. UC2's pause below is only a
presenter cue. Neither recording shows Slack's UI or hosted execution.

UC1 captures are in `evidence/uc1/`: the recording/transcript, pinned verifier
receipt and output, separate park/answer output, and `take.json` for the actual
recorded run. Generate its offline player with:

```sh
node examples/nabis-record/render-cast.mjs \
  examples/nabis-record/evidence/uc1/terminal.cast /path/to/uc1-playback.html UC1
```

### UC2 — synthetic contact intake

Pinned source and full setup: [intake README at 89547eac](https://github.com/AgentWorkforce/relay/blob/89547eac169d3833d2db6c9cac298fe2b649d2d0/demos/nabis-intake/README.md).
Use a separate detached worktree from the existing `relay` checkout, with this
exact commit. From its root:

```sh
npm ci --ignore-scripts
npm run build:core
npm --prefix demos/nabis-intake ci
node --test demos/nabis-intake/intake.test.mjs
env -i PATH="$PATH" node demos/nabis-intake/run.mjs
```

The recording wrapper validates that checkout's HEAD, runs the fixture tests
and replay with only `PATH` inherited, captures commands/output/receipts, then
shows the findings and a five-second presenter pause:

```sh
node examples/nabis-record/rehearse-intake.mjs \
  /Users/khaliqgant/Projects/AgentWorkforce/flows-wt/nabis-intake-source \
  /Users/khaliqgant/Projects/AgentWorkforce/flows-wt/nabis-record-artifacts/uc2
```

Exact input: `[UC2 SYNTHETIC] intake juniper-001`. The fictional contact is
Arden Example at Juniper Demo Cooperative (`arden@juniper-demo.example`).
`slack-event.json`, `sources.json` and `crm.json` are all fixtures.

Narrate: **“Synthetic Slack replay, real Relay handoffs.”** Show the four
acknowledged messages: `uc2-slack-router → uc2-researcher → uc2-crm-drafter →
uc2-independent-reviewer → uc2-slack-router`. All roles are scripted processes;
this take demonstrates no runtime model planning. The independent reviewer
reads the fixtures separately, matches `mock-crm-042` by normalized email, and
marks the unattributed phone `unverifiable`. The phone is removed from the
proposed fields. The reviewer returns findings to the router; this is the
send-back, with no second drafter repair round.

Pause on **`draft_only` and zero CRM writes**. Say: **“This is where a human
reviews the draft before any CRM change.”** Label the pause **recording cue**:
this implementation has no durable human wait or answer/resume transition.
It performs no CRM write before or after that cue.

Show `uc2-presenter` and `uc2-teammate` observing the same shared review ID and
replying in its thread. These are scripted viewers in an in-memory loopback
workspace: a local cloud-workspace stand-in, not hosted multiplayer acceptance.
The source closes its child processes, server and temporary runtime in `finally`.
Capture completion/exit evidence and inspect for leftover demo processes.

The captured take is under `evidence/uc2/`: `terminal.cast` is an asciicast v2
terminal recording, `terminal.txt` is its transcript, `tests.txt` captures the
four fixture checks, and `replay.json` holds that take's synthetic receipts.
Generate an offline HTML player from the recording:

```sh
node examples/nabis-record/render-cast.mjs \
  examples/nabis-record/evidence/uc2/terminal.cast /path/to/uc2-playback.html UC2
```

The player replays captured terminal output; it is not a recording of Slack's
UI. Browser rendering has not been exercised on this machine. No browser or
desktop-capture tool is exposed in this session.

`CDEMOONLY` and `CEXAMPLE01` are fixture channel IDs. They are never approved
live destinations. A future live intake uses the owner's `--slack-record`
adapter and a separately confirmed channel/provider receipt. No live channel
has been supplied for this recording.

## Product answers for the narrator

**Does it plan at runtime?** A model or agent can decide how to carry out its
task using runtime input. This flow's roles, ordering, verification checks,
repair limits and approval boundary are authored control flow. Showing a
specialist handoff does not establish that a model invented the team. If the
demo uses fixed responses, say so; it demonstrates the script, not live model
reasoning. UC1 consumes a planner response for task IDs and dependency order;
our take supplies that response from a fixture. UC2's roles and research use
deterministic fixture code. RFC-0001 §1 defines a Relayflow as a deterministic script composing
agentic primitives; inspect the actual demo source to explain its choices.

**Are the gates scripted?** The acceptance conditions and approval boundary
are declared by the author. The output being assessed can be generated at
runtime. A send-back may be a reviewer judgment routed through a bounded repair
loop; identify whether this take uses a deterministic failed check, actual
reviewer output, or a fixture. Do not equate a positive model statement with a
passing check.

**Does it need my laptop?** A local run executes on that machine and depends on
its running worker and retained state. A hosted submission is a separate mode:
Cloud provisions the runtime and the SDK does not start a local daemon. A
dashboard or observer view alone does not establish hosted execution. This
recording must identify its own placement. Neither source code nor a mock
proves that an account's deployed hosted runtime, integration or human-answer
route is available; those need deployment-specific evidence.

**Can we use Slack?** This checkout's `f.slack` helper uses Relayfile mount
writeback and waits for a receipt. A bot token alone is insufficient; direct
token transport is deferred. `RELAYFLOWS_SLACK_MOCK=1` bypasses credentials and
network. The sample `#test` channel is an example, not the approved destination.

**Does a human pause survive?** The surface declares `f.human` as a durable
wait and the repository tests its unanswered/answered behavior. Show the exact
demo's pending state and answer/resume evidence before making a run-specific
claim. Its `to` field records who is asked; it is not a delivery address.
Hosted answer-route compatibility is explicitly deployment-dependent
in `docs/CLOUD.md`.

Source references at the pinned base: `docs/RFC-0001-everything-is-a-relayflow.md`
§1; `packages/surface/AUTHORING.md` (`human`, `agent`, `dispatch`, `gate`);
`docs/SLACK-HELPER.md`; `docs/CLOUD.md` (hosted submission and answering a Cloud
human gate); `packages/sdk/src/cli.ts` (mirror creation);
`packages/sdk/src/cli/cloud-mirror-session.ts` (deferred registration).
These establish repository behavior and documented limits, not a deployment
attestation or a live acceptance result.

## Cleanup and delivery

Stop only processes started for this take and retain their IDs. Preserve the
synthetic run's data directory until review, including journals and receipts.
Mark or remove only this take's test Slack messages under the approved channel
policy; never delete other history. Revoke only observer tokens created for the
take. Do not disable a shared integration or daemon. Record cleanup outcomes;
do not claim deletion or shutdown without checking it.

Deliver the runbook, owner pins, captured literal commands/output, synthetic
recording (if supported), and a ready review PR labeled `merge-train:hold`.
List mock/live boundaries and blockers beside the artifacts. Keep raw videos
and journals outside Git unless explicitly selected for the review artifact.
Skip decides task closure. Do not send any artifact to a prospect.
