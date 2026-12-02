# Review follow-up

Successor takes rebuild and exercise the same pinned demo revisions. UC1 run
`01M8TVWFRH6DVKR00X95T6VVC0` held `human-8` and recorded a client-asserted fixture
answer before simulated shipment. UC2 shared review `253790575393587200` has
four read handoffs and both named viewers' observations/replies. Both wrappers
exited 0. Their current casts last 28.341s and 26.623s, including source builds.

`evidence/review-regressions.txt` captures four passing regression tests.
`evidence/capture-audit.txt` captures unchanged raw/published cast event timing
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
