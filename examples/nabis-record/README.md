# Internal synthetic recording runbook

Task coordinator: the Agent Relay agent `skip`. Internal delivery only; no prospect distribution.
Branch: `demo/nabis-record`. Deadline: 2026-12-02 17:00 UTC.

## Source revisions and claims

| Take | Exact source exercised | Status |
| --- | --- | --- |
| UC1 pickup routing | `AgentWorkforce/flows@70f329dfbfcd16ce651ab676bd0b5bd17a36ef21` | [Separate held PR #718](https://github.com/AgentWorkforce/flows/pull/718); not a deployment claim |
| UC2 contact intake | `AgentWorkforce/relay@89547eac169d3833d2db6c9cac298fe2b649d2d0` | [Separate held PR #2343](https://github.com/AgentWorkforce/relay/pull/2343); not hosted acceptance |
| Recording base | `AgentWorkforce/flows@fa65e6820a361dba12837eb19799a817f164f1d4` | No installed-machine CLI is substituted |

Both takes show **SYNTHETIC DEMO**. All people, channels, sources and CRM records
are fictional. UC1 has mock model responses, mock Slack, a fixture approver
and simulated shipment. UC2 uses scripted processes exchanging real local
Relay messages; Slack input and CRM are fixtures.

The wrappers refuse wrong commits and staged/unstaged tracked source edits.
They rebuild generated code from those checkouts before executing it: UC1
builds its local Surface, SDK and daemon; UC2 builds Relay core packages.
Dependencies must already be installed as described below. These are local
build/replay claims, not package-signing or deployed-runtime attestations.

## Setup

Start from existing approved checkouts and use separate isolated worktrees.
Do not clone into temporary directories or modify somebody else's worktree.
Set these variables to your local locations before copying the commands:

```sh
export RECORD_ROOT='/absolute/path/to/recording-worktree'
export UC1_SOURCE='/absolute/path/to/pinned-uc1-worktree'
export UC2_SOURCE='/absolute/path/to/pinned-intake-worktree'
export ARTIFACT_ROOT='/absolute/path/to/private-recording-artifacts'
```

Use Node 22.18+ with TypeScript support, npm, Bun, Python 3 and the existing
Rust toolchain at `~/.cargo/bin/cargo`. Prepare UC1 dependencies using the
[pinned owner's instructions](https://github.com/AgentWorkforce/flows/blob/70f329dfbfcd16ce651ab676bd0b5bd17a36ef21/examples/nabis-uc1/README.md#build-from-the-checkout):
install Surface dependencies, install SDK dependencies, link the pinned local
Surface into the SDK, and create the root Surface link. The wrapper checks
that the SDK's Surface resolves to this source checkout before rebuilding it.
Prepare UC2 with `npm ci --ignore-scripts` at its root and
`npm --prefix demos/nabis-intake ci`.

The subprocess environment uses only an explicit executable search path and
the fixture settings it needs. It does not inherit personal tool directories,
Cloud/Slack credentials or model logins. UC1 enforces both
`UC1_SLACK_MODE=mock` and `RELAYFLOWS_SLACK_MOCK=1`; its pinned event bridge
also derives the helper flag from the mock mode. UC2 does not use the Flows
Slack helper: it reads a Slack-event fixture and starts an in-memory,
loopback-only Relay engine.

UC1 calls the local event bridge/SDK directly. Regular signed-in CLI
`flows run/resume` can mirror to Cloud even with `FLOWS_CLOUD_MIRROR=0`;
do not substitute those commands. The empty `AGENT_RELAY_HOME` and lack of
Cloud credentials are additional isolation. The verifier asserts its Cloud
mirror ledger is absent. Neither wrapper creates an observer link.

On macOS, UC1 uses physical source/output paths and physical `TMPDIR`
(`/private/tmp`). The initial clean-env attempt used a `/tmp` alias and
failed daemon attachment. Its redacted output is retained under
`evidence/uc1/initial-failure/`; no demo-source patch was used to resolve it.

## Record and publish selected evidence

Run from `$RECORD_ROOT`. These commands capture real terminal output and
timing as asciicast v2; they do not capture Slack's UI or the desktop.

```sh
mkdir -p "$ARTIFACT_ROOT/uc1" "$ARTIFACT_ROOT/uc2"
python3 docs/evidence/ws13/record.py "$ARTIFACT_ROOT/uc1/terminal" "$RECORD_ROOT" node examples/nabis-record/rehearse-flow.mjs "$UC1_SOURCE" "$ARTIFACT_ROOT/uc1/take"
python3 docs/evidence/ws13/record.py "$ARTIFACT_ROOT/uc2/terminal" "$RECORD_ROOT" node examples/nabis-record/rehearse-intake.mjs "$UC2_SOURCE" "$ARTIFACT_ROOT/uc2/take"
node examples/nabis-record/publish-evidence.mjs "$ARTIFACT_ROOT/uc1" examples/nabis-record/evidence/uc1 UC1
node examples/nabis-record/publish-evidence.mjs "$ARTIFACT_ROOT/uc2" examples/nabis-record/evidence/uc2 UC2
node examples/nabis-record/render-cast.mjs examples/nabis-record/evidence/uc1/terminal.cast "$ARTIFACT_ROOT/uc1/playback.html" UC1
node examples/nabis-record/render-cast.mjs examples/nabis-record/evidence/uc2/terminal.cast "$ARTIFACT_ROOT/uc2/playback.html" UC2
node examples/nabis-record/audit-captures.mjs "$ARTIFACT_ROOT" examples/nabis-record/evidence
```

Raw captures and journals remain in the private artifact directory. The
publisher copies an explicit file list, masks machine usernames, path aliases
and executable search paths, and preserves cast event times and receipt IDs.
The audit compares complete event payloads after those documented redactions,
as well as event timing/types and retained header fields.
Logical home checkout paths and physical volume paths normalize to one
`<WORKTREES>` root. Published command captures are transparently redacted;
replace placeholders with your configured locations when reproducing them.
No journal directory is published. The earlier local captures remain available
outside Git; current committed takes are the successor recordings.

Each case's `terminal.cast` and `terminal.txt` correspond to the same take.
UC1 includes `verification.json` / `verification.txt`, separate
`park.txt` (exit 3), `answer.txt` (exit 0), `take.json`, build captures and
`source-status.txt`. UC2 uses the wrapper's actual filenames:
`uc2-tests.txt`, `uc2-run.txt`, `uc2-replay.json`, `build.txt` and
`source-status.txt`.

UC1's verifier and recorded take are **different runs**, with separate IDs.
The verifier's raw JSON omits the attribution property in its answer summary;
`verification-context.json` labels that identity as a **client-asserted
fixture, not authenticated Slack**. It does not backfill or alter the
verifier's original result. The separate `take.json` preserves the full
journal answer, including `attribution: "client_asserted"`.

The offline HTML player is text playback, not a terminal emulator. ANSI
control sequences are stripped; bare carriage-return overwrite output may
render differently. These takes use newline output. Browser rendering has not
been exercised in this session; generated JavaScript syntax is checked.

## UC1 recording steps

1. Show the source pin and **mock Slack/model/approver; simulated shipment**.
   Exact fixture prompt: `<@UBOTDEMO> nabis-uc1`. `TUC1DEMO`, `CUC1DEMO`,
   `UFIXTURE1` and `UAPPROVER1` are fictional IDs.
2. Show the planner JSON and coder dependency order `baseline → exceptions`.
   The script defines planner/coder/reviewer/repair roles. The graph's task IDs
   and dependencies come from a runtime response; this take supplies that
   response from a fixed model fixture.
3. Show the deliberate missing `held` route and the first review:
   `reject / missing-held-route`. Show repair to `ready → pickup-queue`,
   `held → manual-review`, `canceled → archive`.
4. Show successful re-review and exact deterministic routing checks.
5. Show the actual local `f.human` wait ID/question and no simulated shipment.
   Hold the wait five seconds. Say: **“The workflow is parked before simulated
   shipment. This recording will supply a synthetic fixture answer.”**
6. Apply fixture `approve <request-from-this-run>`. Show the journal answer's
   `slack:@UAPPROVER1` identity and **client-asserted** attribution, followed
   by one `simulate-ship` receipt. No shipment API is called.
7. Show the mock Slack reply in the same fixture thread: **Done**, **Next**,
   **Blocked**. The separate verifier's captured summary records decline/no
   shipment, wrong scope/actor/thread, stale/bot refusals and resumption after
   its own daemon restart. Other source assertions are not claimed as separate
   emitted case results.
8. Show cleanup of the daemon owned by this wrapper. Cleanup uses the spawned
   ChildProcess handle, never a stale PID read from a connection file. An
   already-exited child is accepted. After a bounded grace period, a child that
   ignores SIGTERM receives SIGKILL through the same owned handle. Retain the
   take's synthetic journals. Both wrappers enforce source cleanliness again
   after recording their post-run status capture.

## UC2 recording steps

1. Say **“Synthetic Slack replay, real Relay handoffs.”**
   Exact input: `[UC2 SYNTHETIC] intake juniper-001`. Fictional contact:
   Arden Example, Juniper Demo Cooperative, `arden@juniper-demo.example`.
2. Show four acknowledged messages:
   `uc2-slack-router → uc2-researcher → uc2-crm-drafter →
   uc2-independent-reviewer → uc2-slack-router`.
   These are scripted processes, not a live model-planned team.
   More precisely, these four DM recipients poll the durable inbox and
   explicitly acknowledge their delivery IDs. The SDK maps that terminal
   acknowledgement to `read`. The log's **delivery deferred** diagnostic
   concerns an unavailable provider-push path; no successful push retry is
   claimed. See [the pinned-source/receipt trace](evidence/uc2/delivery-explanation.md).
3. Show normalized email matching `mock-crm-042`. The independently read
   fixture evidence does not support the phone; it is `unverifiable` and
   excluded. The reviewer returns findings to the router. There is no second
   drafter repair round in this implementation.
4. Pause five seconds on `draft_only` and zero CRM writes. Say **“This is where
   a human reviews the draft before any CRM change.”** Label it **presenter
   cue**: UC2 has no durable human wait or approval/resume transition.
5. Show `uc2-presenter` and `uc2-teammate` observing the same non-empty review
   ID and replying in that thread. The wrapper requires both named viewers'
   observation and reply IDs. This is an in-memory local cloud-workspace
   stand-in, not hosted multiplayer acceptance.
   Viewers poll channel history, and the orchestrator verifies their replies
   in the thread. Their notification-delivery acknowledgements are not
   captured or claimed; `read` applies only to the four DM handoff receipts.
6. Finish with reviewed draft only, unsupported phone omitted and zero CRM
   writes. The pinned source closes its children/server/runtime in `finally`.

## Narrator product answers

**Runtime planning versus scripted gates.** A live UC1 agent may determine
how to carry out its task and return a runtime task graph. Roles, ordering
constraints, verification, bounded repair and approval boundaries are authored
control flow. Our UC1 graph/model outputs are fixtures. UC2 roles/research are
deterministic fixture code. Neither recording proves live model reasoning.
An agent's positive statement alone is not a passing deterministic check.

**Hosted versus laptop availability.** These takes run locally and depend on
their machine's worker and retained state. Source supports separate hosted
submission, but a dashboard or observer view does not establish hosted
execution. The account's deployed runtime, integrations and answer route need
separate acceptance evidence. No always-on or hosted claim is made here.

**Human pause and Slack.** UC1 demonstrates a real local durable wait answered
by a synthetic client assertion. UC2 demonstrates a presenter cue. Neither
demonstrates authenticated live Slack approval. The surface's `f.human.to`
records who is asked; it is not a delivery address. Live Flows Slack helpers
use Relayfile mount writeback and receipts; a bot token alone is insufficient.
See RFC-0001 §1, `packages/surface/AUTHORING.md`, `docs/SLACK-HELPER.md` and
`docs/CLOUD.md` at the pinned recording base for repository contracts/limits.

## Live hold, cleanup and delivery

Live Slack stays held. A sample channel called `test`, `CDEMOONLY` or
`CEXAMPLE01` is not an approved destination. A future live take needs the
explicitly approved workspace/channel, authorized sender/designated approver,
existing authenticated ingress and working channel-scoped writeback mount.
UC1's bridge consumes already-authenticated callbacks; it is not an HTTP
signature-verification endpoint. Capture provider receipts and matching test
threads before making delivery claims. Do not connect credentials or change
IAM to make this recording work.

Stop only this take's processes. Retain its synthetic journals until review.
Remove only its test messages under the approved channel policy; never delete
other history or disable shared integrations/daemons. Record cleanup outcomes.

Deliver the runbook, exact source pins, redacted literal command/output
captures, terminal takes and ready review PR with `merge-train:hold`.
No merge, deployment, production action, Cloud mirroring, customer data or
prospect distribution is authorized. The task coordinator (Relay agent
`skip`) decides task closure.
