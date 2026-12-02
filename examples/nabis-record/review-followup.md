# Review follow-up

Successor takes rebuild and exercise the same pinned demo revisions. UC1 run
`01M8TWW221DA9Y8MWSM3F7V22T` held `human-8` and recorded a client-asserted fixture
answer before simulated shipment. UC2 shared review `253794916258074624` has
four read handoffs and both named viewers' observations/replies. Both wrappers
exited 0. Their current casts last 28.043s and 26.834s, including source builds.

`evidence/review-regressions.txt` captures six passing regression tests.
`evidence/capture-audit.txt` captures matching complete redacted event payloads,
retained headers and raw/published cast event timing
and successful generated-player JavaScript parsing; browser rendering is not
claimed. Each case's `source-status.txt` records its own CWD, command, exit 0
and empty stdout. Build commands/output are next to each take.

| Review comment | Disposition and evidence |
| --- | --- |
| 4766231567: environment paths | Minimal subprocess executable path; published captures pass through explicit path redaction. Raw local captures remain outside Git. |
| 4766231578: UC1 cast paths | Redacted header/output strings; event times preserved. `capture-context.json` identifies transformations. |
| 4766231586: attribution summary | Kept the pinned verifier's raw result intact. Added `verification-context.json` labeling the identity client-asserted/fictional. Its run differs from the full journal answer in `take.json`; no raw attribution property was invented. |
| 4766231616: UC2 cast paths | Same redacted publication path and cast-time preservation as UC1. |
| 4766231624: mock transport flag | UC1 explicitly sets both `UC1_SLACK_MODE=mock` and `RELAYFLOWS_SLACK_MOCK=1`; docs distinguish UC2's in-memory transport. |
| 4766231642: absent viewer IDs | `assertSharedReview` requires non-empty review/observation/reply IDs and both distinct expected viewers; negative regression cases passed. |
| 4766231654: stale SDK output | UC1 rebuilds its local Surface, SDK and daemon before importing generated SDK code; captures include the exact build commands. UC2 also rebuilds Relay packages before its replay. |
| 4766231663: stale cleanup PID | Wrapper spawns its own daemon and stops it through its ChildProcess handle. Live/already-exited child tests passed; the actual successor cleanup returned `terminated`. |
| 4766231674: initial failure paths | Initial failure retained as explicitly redacted evidence. |
| 4766231679: CWD alias mismatch | Both original aliases normalize to `<WORKTREES>`; docs explain this mapping rather than implying two checkouts. |
| 4766231689: carriage return rendering | Player and runbook state text playback is not terminal emulation and overwrite output may differ. |
| 4766253546: clean source evidence | Separate `evidence/uc1/source-status.txt` and `evidence/uc2/source-status.txt` with CWD and full redacted command/output. |
| 4766253553: Skip sentence | Clarified that `skip` is this task's Agent Relay coordinator, as required by the task brief; no claim about another product surface. |
| 4766253566: UC2 filenames | Published evidence now uses actual wrapper filenames `uc2-tests.txt`, `uc2-run.txt`, `uc2-replay.json`; publisher commands document the packaging step. |

All takes remain synthetic. Live Slack and merge holds remain. No prospect
delivery, hosted execution, Cloud mirroring, CRM write or shipment API occurred.

## Second feedback round

| Review comment | Disposition and evidence |
| --- | --- |
| 4766456562: optional command header | Publisher preserves a missing optional `command`; regression exercises a valid header without it. |
| 4766456585: output provenance | `audit-captures.mjs` compares complete published events against raw events after declared redactions, plus retained header fields. Negative test replaces payload text while retaining time/type and is rejected. Current audit passed both takes. |
| 4766456592: un-emitted verifier cases | Narrowed runbook/summary claims to emitted fields: approval, decline, refusal list and restart. Duplicate/competing decision assertions are not claimed as separately emitted results. Raw pinned verifier output remains intact. |
| 4766456598: post-run cleanliness | Both wrappers call the pinned-source guard after writing their status captures. Fresh full takes passed these postconditions. |
| 4766456613: ignored SIGTERM | Cleanup escalates to SIGKILL only through the owned ChildProcess handle, then waits for exit. A regression child with an installed SIGTERM-ignore handler was force-stopped. |
| 4766456625: reused reply receipts | Shared-review validation requires both reply IDs and the root post ID to be distinct. Regression rejects a duplicated reply and a root-post ID used as a reply. |
| 4766456637: failed command diagnostics | Captures now record signal, error message and error code alongside exit status. ENOENT spawn and ETIMEDOUT/SIGTERM tests passed. |

## Delivery-diagnostic clarification

Comment 4766567546 is addressed by
`evidence/uc2/delivery-explanation.md` and the captured passing correlation in
`deferred-delivery-trace.txt`. All four deferred-push DM delivery IDs match the
four final explicit inbox-ack receipts. The pinned SDK maps `acked` to `read`.
Provider push completion is not claimed. The six other deferred notification
IDs have no captured acknowledgement proof; shared-viewer visibility is
established separately through channel-history and thread reads. The take is
unchanged. This is documentation/evidence correlation only, so no source
runtime or regression-test implementation changed and no new take was needed.
