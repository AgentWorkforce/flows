# Changelog

All notable changes to flows are listed here. Every package in this repository
(`@relayflows/sdk`, `@relayflows/surface`, the runtimes and `relayflows`)
is released together under one version.

This file is generated from merged PR titles: see
[changelog.d](changelog.d/README.md). Do not edit it by hand.

## [Unreleased]

## [3.1.1] - 2026-12-31

### Changed

- Let Babysitter run on every 3.x SDK and Surface (#729, willwashburn, 2026-12-31)
- ci: generate CHANGELOG.md from merged PR titles (#730, willwashburn, 2026-12-30)

### Fixed

- fix(sdk): pin the hosted runner to Babysitter 0.2.2 (#731, willwashburn, 2026-12-31)

## [3.1.0] - 2026-12-30

### Changed

- chore(deps): upgrade ai-hist to 0.67.0 and stop shipping unused dependencies (#724, willwashburn, 2026-12-30)
- Use the repo&#39;s own Surface in the SDK, and relayfile adapters without cheerio (#726, willwashburn, 2026-12-30)
- Resolve Oneleet code security findings (#725, willwashburn, 2026-12-30)
- Update the embedded and installed re2js engine to 2.8.7 (#714, willwashburn, 2026-12-29)
- Pin the hosted runner to Babysitter 0.2.1 for SDK 3 (#717, willwashburn, 2026-12-28)
- Use version-correct Babysitter fixtures for SDK 3 tests (#716, willwashburn, 2026-12-28)
- Prevent repeat Zendesk outreach from the same sheet (#723, khaliqgant, 2026-12-16)
- Add a Zendesk reschedule-outreach example flow (#721, khaliqgant, 2026-12-13)
- Declare native Babysitter compatibility with SDK and Surface 3.0 (#715, willwashburn, 2026-11-28)

## [3.0.0] - 2026-11-27

### Added

- feat(sdk): read script memory with ai-hist 0.63 (#713, willwashburn, 2026-11-27)

### Changed

- ci: approval-gated fast path on Blacksmith runners (#712, khaliqgant, 2026-11-15)

## [2.1.0] - 2026-11-11

### Added

- feat(sdk): replace Relay broker execution with node spawn (#707, AgentRelayBot, 2026-11-11)

## [2.0.67] - 2026-11-11

### Changed

- Fix GitLab collection reads and standalone authored imports (#711, khaliqgant, 2026-11-11)

## [2.0.66] - 2026-11-09

### Fixed

- fix(sdk): accept @agent-relay/sdk 18 as an optional peer (#709, khaliqgant, 2026-11-09)

## [2.0.65] - 2026-11-06

### Fixed

- fix(cloud): accept canonical answer receipts (#706, khaliqgant, 2026-11-06)

## [2.0.64] - 2026-11-06

### Fixed

- fix(release): use supported macOS runner (#704, khaliqgant, 2026-11-06)
- fix(cloud): distinguish GitLab webhook readiness (#703, khaliqgant, 2026-11-06)

## [2.0.63] - 2026-11-04

### Fixed

- fix(cloud): preserve unhealthy integration identity (#702, khaliqgant, 2026-11-04)

## [2.0.62] - 2026-11-04

### Fixed

- fix(sdk): accept @agent-relay/sdk and harness-driver 17 as optional peers (#701, kjgbot, 2026-11-04)

## [2.0.61] - 2026-11-04

### Fixed

- fix(sdk): accept @agent-relay/sdk and harness-driver 16 as optional peers (#700, kjgbot, 2026-11-04)

## [2.0.60] - 2026-11-03

### Fixed

- fix(gitlab): ship canonical helper paths and accept Relay 15.1 peers (#699, khaliqgant, 2026-11-03)

## [2.0.59] - 2026-11-03

### Added

- feat(sdk): add durable TypeSafe Jev classification steps (#698, khaliqgant, 2026-11-03)

### Fixed

- fix(land): prove push access only on E/F, and fence F&#39;s push on the land ref (#695, khaliqgant, 2026-11-03)
- fix(land): refuse mismatched hosted merge modes (#694, kjgbot, 2026-11-03)

## [2.0.58] - 2026-11-03

### Fixed

- fix(land): restore supported Claude and Codex model pins (#693, kjgbot, 2026-11-03)

## [2.0.57] - 2026-11-03

### Added

- feat: add native Devin agent harness (#691, kjgbot, 2026-11-03)

### Fixed

- fix(land): cli-launch failures end needs&#95;human; codex login preflight (#692, khaliqgant, 2026-11-02)

## [2.0.56] - 2026-11-02

### Added

- feat(land): mergePolicy.mode &#34;auto&#34; — real GitHub gate, squash push (#690, khaliqgant, 2026-11-02)
- feat(land): generic land.flow.ts + land.config schema (shadow mode) (#687, khaliqgant, 2026-10-30)
- feat: add self-contained broker-backed issue swarm flow (#664, willwashburn, 2026-10-28)
- feat(sdk): run saved flows by name and report local runs (#662, willwashburn, 2026-10-28)

### Changed

- perf(sdk): hash the Surface package with concurrent reads, same digest (#683, miyaontherelay, 2026-10-26)

### Fixed

- fix(land): deepen a shallow clone before comparing against the base (#688, khaliqgant, 2026-10-30)
- fix(sdk): refuse a reordered serial resume instead of re-running a completed step (#685, miyaontherelay, 2026-10-26)

## [2.0.55] - 2026-10-26

### Changed

- perf(sdk): probe and hash the authored Node once per CLI process (#681, miyaontherelay, 2026-10-22)
- test(sdk): budget the run-read-load-live handshake like its reads (#678, miyaontherelay, 2026-10-21)

### Fixed

- fix(surface): keep waitForSignal&#39;s transport out of the authored gate on Node 22 (#682, miyaontherelay, 2026-10-22)

## [2.0.54] - 2026-10-19

### Added

- feat(surface): dependency-free hosted completion-signal helper (2.0.54) (#677, miyaontherelay, 2026-10-19)

### Changed

- test(sdk): wait for the daemon to exit before removing agent-artifacts-live data (#679, miyaontherelay, 2026-10-19)

## [2.0.53] - 2026-10-19

### Fixed

- fix: enable parallel f.run in hosted standalone (2.0.53) (#676, miyaontherelay, 2026-10-19)

## [2.0.52] - 2026-10-18

### Changed

- Run authored f.run children concurrently (#667, miyaontherelay, 2026-10-18)

## [2.0.51] - 2026-10-16

### Added

- feat(sdk): add run completion signal helpers (#665, miyaontherelay, 2026-10-16)
- feat(sdk): skip unchanged syncCode uploads by digest (#666, miyaontherelay, 2026-10-16)

### Changed

- Scope delivered secrets to declared steps (#668, miyaontherelay, 2026-10-16)
- Test: stabilize budgeted reader disconnect assertion (#671, miyaontherelay, 2026-10-16)
- test(kernel): wait for durable run before agent crash boundary kill (#669, miyaontherelay, 2026-10-16)
- Test: isolate SDK artifact gate filesystem races (#670, miyaontherelay, 2026-10-16)

### Fixed

- fix(sdk): withhold a Cloud refusal that quotes an envSecrets value (#650, khaliqgant, 2026-10-14)

## [2.0.50] - 2026-10-13

### Changed

- CLI: explain observer setup and forward Cloud run budgets (#660, khaliqgant, 2026-10-12)

## [2.0.49] - 2026-10-12

### Fixed

- fix(kernel,sdk): continue a CLI deadline in the dirty workspace (#659, khaliqgant, 2026-10-12)

## [2.0.48] - 2026-10-11

No merged pull requests. See the [release](https://github.com/AgentWorkforce/flows/releases/tag/v2.0.48).

## [2.0.47] - 2026-10-11

### Added

- feat: mandatory agent-key withholding for deterministic steps (--det-withhold) (#658, khaliqgant, 2026-10-11)

### Fixed

- fix(babysitter): merge trunk in the checkout&#39;s own step; stop the stash masking a failure (#657, khaliqgant, 2026-10-10)

## [2.0.46] - 2026-10-10

### Added

- feat(sdk): add immutable Flow Tool manifest contracts (#568, kjgbot, 2026-10-10)

### Changed

- Make f.run timeouts safer and explicit (#656, kjgbot, 2026-10-10)
- helper writeback: 3s delivery-receipt budget fails f.github/f.slack steps on Cloud even though the write is delivered (#626, agent-relay-code, 2026-10-10)
- Flaky: event-await-cli &#34;parks, restarts, and replays two event wakes&#34; exits 1 instead of parking after daemon restart (#640, agent-relay-code, 2026-10-10)

## [2.0.45] - 2026-10-10

### Fixed

- fix(kernel): per-run step environment for f.run (F1) (#655, khaliqgant, 2026-10-10)

## [2.0.44] - 2026-10-10

### Changed

- docs: f.run on the local daemon runs serially and in the daemon&#39;s env (#654, AgentRelayBot, 2026-10-10)
- test(ops): prove cargo.sh keeps a host rustup shim working (#649, khaliqgant, 2026-10-10)

### Fixed

- fix(sdk): flows status shows a one-argument done(&#34;step&#95;failed&#34;) (#653, AgentRelayBot, 2026-10-10)

## [2.0.43] - 2026-10-10

### Added

- feat(examples): self-improvement flow v1 — read runs, propose prompt+structure edits, open PR (#643, khaliqgant, 2026-10-10)
- feat(sdk): runInCloud envSecrets option for per-run sandbox secrets (#645, khaliqgant, 2026-10-10)
- feat(sdk): flows eval — re-run a flow version against a frozen suite as a deploy gate (#642, khaliqgant, 2026-10-10)
- feat(babysitter): fixer task modes for the merge-train agent (P2) (#644, khaliqgant, 2026-10-10)
- feat(babysitter): resume the previous wake&#39;s agent session on a reused box (F4) (#637, khaliqgant, 2026-10-09)
- feat(sdk,kernel): f.agent resume continues a recorded CLI session (#636, khaliqgant, 2026-10-09)
- feat(babysitter): keep the fixer&#39;s PR checkout across reused sandboxes (F3a) (#635, khaliqgant, 2026-10-09)
- feat(babysitter): standalone fixer that proposes a patch and never pushes (#638, khaliqgant, 2026-10-09)
- feat(babysitter): wake on real PR review feedback, not only verdicts (#633, khaliqgant, 2026-10-09)
- feat(babysitter): pin standalone launch artifact (#616, kjgbot, 2026-10-06)

### Changed

- chore(ops): remove the flows-watchdog Relayflow v1 schedule source (#629, khaliqgant, 2026-10-10)
- revert: trunk-only CI gating (repo not in merge-train core set) (#632, kjgbot, 2026-10-08)
- docs(agents): install merge-train snippet (#631, kjgbot, 2026-10-08)
- ci: run CI only for trunk PRs and main pushes (#630, kjgbot, 2026-10-08)
- docs(examples): software-factory is a plain example; Software Garden lives in agentrelay.com (#628, khaliqgant, 2026-10-08)
- Authoring docs describe a 2.0.8-era surface; refresh against 2.0.19, starting with f.run&#39;s undocumented 30s default lease (#615, agent-relay-code, 2026-10-08)
- flows check refuses a Cloud-bound f.slack flow locally (helper&#95;slack.credential&#95;missing) before printing REQUIRES (#618, agent-relay-code, 2026-10-08)
- relayflowd run.get times out under CPU load and kills the run: a flow&#39;s own test suite can destroy 30 steps of journaled work (#613, agent-relay-code, 2026-10-08)
- CLI: surface needs&#95;human from Cloud (--wait) and add flows answer --cloud (answer + resume in one command) (#624, agent-relay-code, 2026-10-08)
- flows check never talks to the daemon, so it structurally cannot catch spec/daemon skew (#619, agent-relay-code, 2026-10-08)
- unprovable&#95;effects warns once per step and fires on nearly every real spec, so the warning channel carries no signal (#621, agent-relay-code, 2026-10-08)
- No detached run mode: --local-agent binds the agent worker to the invoking terminal (#622, agent-relay-code, 2026-10-08)
- flows: refresh an expired agent-relay cloud login instead of asking for a re-login (#614, agent-relay-code, 2026-10-08)
- regex&#95;match gates fail in the standalone runtime: Cannot find module &#39;re2js&#39; (#623, agent-relay-code, 2026-10-08)

### Fixed

- fix(babysitter): ignore executable bits the sandbox&#39;s filesystem dropped (#652, khaliqgant, 2026-10-10)
- fix(self-improvement): restore the shipped-source-models contract (unblocks cloud-runtime-artifact) (#651, khaliqgant, 2026-10-10)
- fix(babysitter): propose from a private git dir, never the checkout&#39;s .git (#646, khaliqgant, 2026-10-10)
- fix(sdk): implement f.memory.learn so findings persist across runs (#641, khaliqgant, 2026-10-10)
- fix(ops): handle host rustup cargo shims correctly (#601, Rahulstark2, 2026-10-10)
- fix(sdk): pass agent task text after an end-of-options separator (#625, AgentRelayBot, 2026-10-08)
- fix(sdk): persist Codex step history (#617, kjgbot, 2026-10-06)

## [2.0.42] - 2026-10-04

### Changed

- ci: run the CLI packaging gate when its own inputs change (#610, khaliqgant, 2026-10-04)

### Fixed

- fix(sdk): de-flake #611 (word&#95;count&#95;bounds EPIPE, queued-agents timing) (#612, AgentRelayBot, 2026-10-04)

## [2.0.41] - 2026-10-04

### Fixed

- fix(sdk): declare typescript and undici as runtime dependencies so flows check works on a clean install (#608, agent-relay-code, 2026-10-04)
- fix(cli): flows deploy --repo can target GitLab (#609, agent-relay-code, 2026-10-04)

## [2.0.40] - 2026-10-04

### Changed

- Agent steps need a time limit: one f.agent can spend a flow&#39;s whole budget (#606, agent-relay-code, 2026-10-04)
- Babysitter PR 3: standalone diagnose-and-comment flow (webhook-only, no push) (#599, AgentRelayBot, 2026-10-03)

## [2.0.39] - 2026-10-03

### Added

- feat(sdk): flows deploy --flow, flows versions, flows rollback (cloud#4115) (#597, AgentRelayBot, 2026-10-03)

### Changed

- Harden agent transport recovery and diagnostics (#501, kjgbot, 2026-10-03)

## [2.0.38] - 2026-10-01

### Fixed

- fix: follow lost worker leases and retried attempts instead of abandoning the run (customer issue 1) (#593, miyaontherelay, 2026-10-01)
- fix: pin models in first-party v2 flows (#584, khaliqgant, 2026-10-01)
- fix(sdk): an authored budget refusal names the limit it crossed (#594, khaliqgant, 2026-10-01)

## [2.0.37] - 2026-09-30

### Added

- feat: journal each step&#39;s actual cost beside its metered charge (display only) (#595, khaliqgant, 2026-09-30)

### Fixed

- fix(sdk): isolate local agent credentials from authored code (#596, khaliqgant, 2026-09-30)

## [2.0.36] - 2026-09-30

### Added

- feat: add durable Event Await suspension protocol (#441, miyaontherelay, 2026-09-30)

### Fixed

- fix(sdk): accept a suspended known status in readCompletedStepOutput (main typecheck) (#592, khaliqgant, 2026-09-30)
- fix(sdk): read an authored step&#39;s terminal completion, not a retried attempt (#590, khaliqgant, 2026-09-30)
- fix(sdk): name why a model probe failed instead of &#34;verify the model name&#34; (#591, AgentRelayBot, 2026-09-30)

## [2.0.35] - 2026-09-29

No merged pull requests. See the [release](https://github.com/AgentWorkforce/flows/releases/tag/v2.0.35).

## [2.0.34] - 2026-09-29

### Added

- feat(sdk): add durable child-flow dispatch (#588, miyaontherelay, 2026-09-29)
- feat(sdk): compose hosted Garden Babysitter (#585, AgentRelayBot, 2026-09-28)

### Changed

- A failed-review verdict is permanent, but the branch it judged is not (#575, agent-relay-code, 2026-09-26)

### Fixed

- fix(sdk): forward managed Cursor and Grok routing (#587, kjgbot, 2026-09-29)
- fix(sdk): harden hosted loader, lock names, and base matching (#583, AgentRelayBot, 2026-09-25)

## [2.0.33] - 2026-09-25

### Changed

- Report unpriced spend honestly, and parse the rest of Codex&#39;s items (#582, khaliqgant, 2026-09-25)
- Expose helper resource catalogs and honor shadowed context bindings (#516, agent-relay-code, 2026-09-25)

## [2.0.32] - 2026-09-25

### Added

- feat(sdk): linear:events=assigned&#124;all — delegate tickets on assignment (#581, khaliqgant, 2026-09-25)

### Changed

- Put a local run on the Cloud dashboard, opt-in (#580, khaliqgant, 2026-09-25)

### Fixed

- fix(sdk): reuse authored CLI probes for each run so concurrent f.llm never outlives its lease (#561) (#576, agent-relay-code, 2026-09-24)
- fix(cli): support --version and -V (#579, khaliqgant, 2026-09-24)
- fix(sdk): widen --on trigger grammar; write Linear closing reference (#578, khaliqgant, 2026-09-24)

## [2.0.31] - 2026-09-24

### Added

- feat: add defensible durability eval foundation (#566, kjgbot, 2026-09-24)
- feat(examples): prompt-lab — the Prompt Lab product brief as one relayflow (#559, khaliqgant, 2026-09-23)

### Changed

- retries&#95;exhausted reports only the last attempt&#39;s failure and hides the first (#519, agent-relay-code, 2026-09-24)
- A failing subprocess&#95;gate journals empty stdout/stderr: the lowering uses stdio:&#39;inherit&#39; and the daemon&#39;s stdio is captured nowhere (#520, agent-relay-code, 2026-09-24)
- The worker-parked message names --local-agent only for &#39;flows run&#39; on a spec path, and &#39;flows resume --local-agent&#39; silently ignores the flag (#518, agent-relay-code, 2026-09-24)
- flows check knows which specs will park or fail at run time, and says nothing: spend the analysis it already does (#517, agent-relay-code, 2026-09-24)
- RFC: expose Relayflows as callable agent tools (#567, kjgbot, 2026-09-23)
- Remove prompt lab example moved to apricot-flows (#565, willwashburn, 2026-09-23)
- f.agent options.cwd is accepted by the SDK and refused by the kernel (invalid&#95;spec: unknown field &#34;cwd&#34;) (#512, agent-relay-code, 2026-09-23)
- No advisory deterministic step: v2 gates every deterministic step on exit code, so repair-before-failure flows all re-invent &#39;&#124;&#124; true&#39; (#521, agent-relay-code, 2026-09-23)
- flows status --cloud / flows logs: show running steps, add --watch and --follow (#545, agent-relay-code, 2026-09-23)
- sdk: a stale lease error from the local LLM worker kills the whole run, though the kernel already retried the step (#562, agent-relay-code, 2026-09-23)
- chore(examples): drop a stray .claude settings file from prompt-lab (#563, khaliqgant, 2026-09-23)
- Software factory change (#547, agent-relay-code, 2026-09-23)

### Fixed

- fix(kernel): stamp each start when journaled, not when its batch was elected (#577, khaliqgant, 2026-09-24)
- fix(observer): project each run into its channel and scope the link to it (#570, khaliqgant, 2026-09-24)
- fix(sdk): read helper references as syntax, and drop the surface peer override (#572, khaliqgant, 2026-09-24)
- fix(sdk): unbreak main — artifact-gate test under the run-root contract (#573, khaliqgant, 2026-09-24)

## [2.0.30] - 2026-09-23

### Added

- feat(sdk): isolate hosted Babysitter capability (#552, khaliqgant, 2026-09-23)

### Changed

- port(drive-cloud): emit the tick as a v2 kernel spec (#455, AgentRelayBot, 2026-09-23)
- ci: provision hosted extension sandbox (#557, khaliqgant, 2026-09-23)

### Fixed

- fix(sdk): judge fenced llm replies by their content; resume past a predicate gate (#558, khaliqgant, 2026-09-23)

## [2.0.29] - 2026-09-23

### Added

- feat(sdk): carry the authored step index (label, after) in &#96;flows status --json&#96; (#556, khaliqgant, 2026-09-23)

## [2.0.28] - 2026-09-22

### Added

- feat(sdk): record a named step DAG for authored flows (#553, khaliqgant, 2026-09-22)
- feat(examples): task-graph — a plan of subtasks run as parallel agents, plus a skill to run it on Cloud (#555, khaliqgant, 2026-09-22)

### Changed

- Software factory change (#539, agent-relay-code, 2026-09-22)
- Software factory change (#538, agent-relay-code, 2026-09-22)

### Fixed

- fix(sdk,kernel): run authored agents in parallel under --local-agent (#554, khaliqgant, 2026-09-22)

## [2.0.27] - 2026-09-22

### Changed

- Software factory change (#546, agent-relay-code, 2026-09-22)

## [2.0.26] - 2026-09-22

### Added

- feat(extensions): native Babysitter turn handler (#551, AgentRelayBot, 2026-09-22)
- feat(sdk): prepare pinned Babysitter catalog export (#550, AgentRelayBot, 2026-09-22)
- feat(surface): give the gitlab helper its issue and merge-request surface (#537, khaliqgant, 2026-09-22)

### Fixed

- fix(sdk): fail closed on hosted extension dispatch (#549, miyaontherelay, 2026-09-22)
- fix(surface): ship Babysitter GitHub actions (#543, miyaontherelay, 2026-09-22)
- fix(examples): fail closed on factory PR metadata (#544, miyaontherelay, 2026-09-21)

## [2.0.25] - 2026-09-21

### Added

- feat(sdk): schema-2 flow-extension plugins — install, lock, compose, hooks, hosted deploy (#528, khaliqgant, 2026-09-21)

## [2.0.24] - 2026-09-21

### Added

- feat(babysitter): schema-2 flow-extension with merge-gate hook (#529, khaliqgant, 2026-09-21)

## [2.0.23] - 2026-09-21

### Added

- feat(babysitter): Babysitter v2 — resident GitHub subscription contract with wake-hint binding (#526, AgentRelayBot, 2026-09-21)
- feat: opt-in durable cross-CLI agent communication through Relay (#500, khaliqgant, 2026-09-20)

### Changed

- Software factory change (#527, agent-relay-code, 2026-09-20)
- Software factory change (#515, agent-relay-code, 2026-09-20)
- sdk(cloud): render a run&#39;s error as lines, not one control-char smear (#498, khaliqgant, 2026-09-20)
- sdk(cloud): flows runs / logs / status --cloud — read a hosted run with the user&#39;s own credential (#496, khaliqgant, 2026-09-20)

### Fixed

- fix(sdk): make a cli&#95;unauthenticated refusal say why the probe failed (#536, khaliqgant, 2026-09-21)
- fix(sdk): preserve authored child-run evidence and failure diagnostics (#499, agent-relay-code, 2026-09-20)

## [2.0.22] - 2026-09-19

### Added

- feat(sdk): flows status — a run&#39;s own state from its journal, offline; discovery env; transcript tails (#492, khaliqgant, 2026-09-19)
- feat(sdk): journal a redacted, bounded transcript digest for every agent and llm attempt (#491, khaliqgant, 2026-09-19)

### Changed

- Software factory change (#488, agent-relay-code, 2026-09-19)
- workflows: stuck-run-triage — read-only triage for a Cloud run that will not finish (#490, khaliqgant, 2026-09-19)

### Fixed

- fix(sdk): derive the artifact exclusion from the attempt identity, and document the trap (#495, khaliqgant, 2026-09-19)
- fix(drive-cloud): self-materialize the repo when a Cloud schedule ships no working tree (#480, kjgbot, 2026-09-19)

## [2.0.21] - 2026-09-19

### Changed

- workflows(pr-review): one review comment per PR, edited in place (#481, khaliqgant, 2026-09-19)

### Fixed

- fix(sdk): complete a Claude agent step on its result, not only on exit (#484, kjgbot, 2026-09-19)

## [2.0.20] - 2026-09-18

### Added

- feat(sdk): f.human &#96;to&#96; forms (slack:#channel, slack:@user, github:@user, approver) — reported as humanWait.recipient, required by flowRequirements (#472, khaliqgant, 2026-09-18)

### Changed

- workflows(pr-review): post the review via REST with GH&#95;TOKEN — f.github has no mount on Cloud (#479, khaliqgant, 2026-09-18)
- workflows: pr-review.flow.ts — this repo&#39;s own PR reviewer (Cloud pull&#95;request listener) (#476, khaliqgant, 2026-09-18)
- examples: pin cli in pr-review-pipeline and stale-issues so the Deploy Flow button works on Cloud (#477, khaliqgant, 2026-09-18)
- docs(examples): Deploy Flow button at the top of each example README (#469, khaliqgant, 2026-09-18)

## [2.0.19] - 2026-09-18

### Added

- feat(sdk): expose the flows CLI as a mountable relay CLI surface (#451, AgentRelayBot, 2026-09-18)

## [2.0.18] - 2026-09-18

### Added

- feat(kernel,sdk,surface): f.human parks on wait.human; flows answer resumes it (#466, khaliqgant, 2026-09-18)
- feat(sdk,cli): flow requirements and integration connect prompts on deploy/schedule/run --cloud (#465, khaliqgant, 2026-09-18)

### Changed

- docs(readme): add prpm install path for the writing-relayflows skill (#463, kjgbot, 2026-09-18)

### Fixed

- fix(sdk): a flows.json without &#96;models&#96; is not a model registry — unblocks examples/pr-review-pipeline (#467, khaliqgant, 2026-09-18)

## [2.0.17] - 2026-09-18

### Added

- feat(surface): trigger namespaces for every relayfile adapter with webhooks (#456, khaliqgant, 2026-09-18)
- feat(surface): github.check&#95;run and github.issue&#95;comment triggers (#446, khaliqgant, 2026-09-17)
- feat(sdk,surface): journaled agent artifacts, artifact&#95;exists gate, predicate gates (#449, khaliqgant, 2026-09-17)
- feat(sdk,surface): flows schedule/schedules/unschedule and schedule.cron/every triggers (#452, khaliqgant, 2026-09-17)

### Changed

- examples(pr-reviewer): keep the shell gate on the review file, and document why (#459, khaliqgant, 2026-09-18)
- chore: remove stray summary.md from repo root (#454, kjgbot, 2026-09-17)
- examples: software-factory and stale-issues for the README use cases (#450, khaliqgant, 2026-09-17)
- Software factory change (#448, agent-relay-code, 2026-09-17)
- examples(pr-reviewer): port the wepost PR reviewer to flows v2 (#447, khaliqgant, 2026-09-17)
- evidence(440): production proofs for the hosted CLI and the v2.0.16 pin move (#444, khaliqgant, 2026-09-17)

### Fixed

- fix(sdk): name Cloud&#39;s authored-surface refusal and unloadable sources (#461) (#462, khaliqgant, 2026-09-18)
- fix(sdk): preflight skips comments, assignments and shell builtins before probing a command (#460, khaliqgant, 2026-09-18)

## [2.0.16] - 2026-09-17

### Added

- feat(sdk): hosted CLI — run --cloud --sync-code, sync, deploy/deployments/undeploy (#440, khaliqgant, 2026-09-17)

### Changed

- Software factory change (#439, agent-relay-code, 2026-09-17)

### Fixed

- fix(sdk): populate f.agent artifacts instead of hardcoding &#91;&#93; (#434, khaliqgant, 2026-09-17)

## [2.0.15] - 2026-09-17

### Added

- feat(sdk): refuse undeliverable provider triggers at author time (#437, kjgbot, 2026-09-17)

### Changed

- docs(spec): body-level &#96;on&#96; — buffered subscriptions with idle/deadline bounds (#433, miyaontherelay, 2026-09-17)

### Fixed

- fix(sdk): lower done(&#34;step&#95;failed&#34;) in the authored executor (#436, kjgbot, 2026-09-17)

## [2.0.14] - 2026-09-16

### Fixed

- fix(sdk): classify an authored resume step failure as step&#95;failed (#431, kjgbot, 2026-09-16)

## [2.0.13] - 2026-09-16

### Fixed

- fix(sdk): make a failed step diagnosable instead of a protocol&#95;error (#430, kjgbot, 2026-09-16)
- fix(drive): trust an escalation only when this tick wrote it (#429, kjgbot, 2026-09-16)
- fix(sdk,kernel): carry unmetered dollars across prior spend (#425, kjgbot, 2026-09-16)
- fix(sdk): make unmetered budget spend explicit and finish the #421 contract (#423, kjgbot, 2026-09-16)

## [2.0.12] - 2026-09-15

### Added

- feat: make authored TypeScript flow roots durable (#405, miyaontherelay, 2026-09-15)

### Fixed

- fix(sdk): make model pricing non-blocking for dollar budgets (#421, kjgbot, 2026-09-15)
- fix: preserve authored await verification in standalone runtime (#419, miyaontherelay, 2026-09-15)
- fix(sdk): default Claude steps to Opus 5 (#418, miyaontherelay, 2026-09-15)
- fix(sdk): allow inline models without registry (#411, miyaontherelay, 2026-09-15)
- fix(kernel): carry agent transport in specs (#412, miyaontherelay, 2026-09-15)
- fix(sdk): keep polling Cloud runs while launching (#409, miyaontherelay, 2026-09-15)

## [2.0.11] - 2026-09-15

### Fixed

- fix(ci): wait for the registry before regenerating release lockfiles (#407, khaliqgant, 2026-09-15)
- fix(sdk): await durable Relay agent task completion (#404, miyaontherelay, 2026-09-15)
- fix(schema): generate schemas for readonly array grants (#398, miyaontherelay, 2026-09-15)

## [2.0.10] - 2026-09-14

### Added

- feat(sdk): first-class headless adapter per agent CLI (#141) (#382, kjgbot, 2026-09-12)
- feat(sdk): webhook receiver hardening — auth, rate limit, provider-shape (#304) (#384, kjgbot, 2026-09-12)
- feat(sdk): agent-relay transport for f.agent (#385) (#386, kjgbot, 2026-09-12)
- feat(sdk): webhook receiver loaded-flow admission (#303) (#380, kjgbot, 2026-09-12)
- feat(kernel): lens follow-ups — vocabulary owner, render bound, ordering (#197) (#376, kjgbot, 2026-09-12)
- feat(surface,sdk): lower postfix .gate(config) to slice-P named gates (#372, kjgbot, 2026-09-12)
- feat(kernel,sdk): preserve failed deterministic attempt output in step.completed (#292) (#367, kjgbot, 2026-09-12)
- feat(sdk): deterministic failure diagnostic surfaces exit code + stderr excerpt (#276) (#366, kjgbot, 2026-09-12)
- feat(sdk): wire workspace:/tools.fs: scope-compiler into preflight (#308) (#359, kjgbot, 2026-09-12)
- feat(sdk): flows build gates on flows check green (#318) (#360, kjgbot, 2026-09-12)
- feat(surface,sdk): helpers runtime fanout via codegen for 46 relayfile providers (#340) (#342, kjgbot, 2026-09-12)
- feat(sdk): named data gates v1 (#322) (#353, kjgbot, 2026-09-12)
- feat(sdk): YAML helper verbs compile to effect steps (#345) (#349, kjgbot, 2026-09-12)
- feat(examples,sdk): PR-close-loop flow — subscribe to CI+Bugbot, fix until green (#354) (#355, kjgbot, 2026-09-11)
- feat(surface,sdk,kernel): deterministic-step timeout option f.run with timeout (#343) (#350, kjgbot, 2026-09-11)
- feat(surface): Slack Block Kit typing on f.slack.post (#347) (#352, kjgbot, 2026-09-11)
- feat(surface,sdk): provider-specific event triggers via codegen (#346) (#351, kjgbot, 2026-09-11)
- feat(examples): prospect demo flow — LLM to Slack to observer (#344) (#348, kjgbot, 2026-09-11)
- feat(sdk,surface): plugin registry — flows add helper-&#60;name&#62; (#305) (#336, kjgbot, 2026-09-11)
- feat(sdk,kernel): agent-pty sidechannel for out-of-band inspection (#334) (#338, kjgbot, 2026-09-11)
- feat(sdk): flows deploy — publish digest to bucket + run from digest (#333) (#337, kjgbot, 2026-09-11)
- feat(surface,sdk,kernel): agent-to-agent effect channel via broker transport (#335) (#339, kjgbot, 2026-09-11)
- feat(surface,sdk,kernel): event triggers via webhook + inbox watcher (#301) (#317, kjgbot, 2026-09-11)
- feat(surface,sdk): f.memory via ai-hist — recall/why/learn (partial #307) (#330, kjgbot, 2026-09-11)
- feat(surface,sdk,kernel): budget header + spend attribution (#306) (#315, kjgbot, 2026-09-11)
- feat(cli): flows check --watch for save-time authoring feedback (#319) (#327, kjgbot, 2026-09-11)
- feat(schema): publish @relayflows/schema for YAML editor validation (#320) (#326, kjgbot, 2026-09-11)
- feat(surface): typed helper-namespace codegen (partial #324) (#332, kjgbot, 2026-09-11)
- feat(sdk): flows build — immutable content-addressed bundle (#298) (#316, kjgbot, 2026-09-11)
- feat(ts-plugin): @relayflows/ts-plugin scaffold — cross-file authoring checks (partial #323) (#331, kjgbot, 2026-09-11)
- feat(sdk): scope-compiler + mount-registry for workspace: auth (partial #308) (#329, kjgbot, 2026-09-11)
- feat(surface,sdk): named agent flow composition via use: — surface + loader (#300) (#328, kjgbot, 2026-09-11)
- feat(surface,sdk): f.mcp tools declaration + preflight-connect (#302) (#313, kjgbot, 2026-09-11)
- feat(kernel,sdk): content-addressed step memoization across spec edits (#321) (#325, kjgbot, 2026-09-11)
- feat(surface,sdk): f.slack helper namespace (#299) (#314, kjgbot, 2026-09-11)
- feat(sdk): flows replay verb — journal time-travel (#309) (#312, kjgbot, 2026-09-11)
- feat(surface,sdk): expose cli/model on Ctx.agent options (#310) (#311, kjgbot, 2026-09-11)
- feat(sdk): lower f.llm in the TS surface + declarative output binding (#273 #275) (#296, miyaontherelay, 2026-09-11)
- feat(testdata): promote shakedown scenarios into testdata/shakedown/ (#288, kjgbot, 2026-09-10)
- feat(cli): emit Observer: URL on run start when a workspace key is present (#264) (#269, kjgbot, 2026-09-10)
- feat: scaffold local flows with SDK progress and a local agent worker (#247, khaliqgant, 2026-09-09)
- feat(sdk): submit declarative flows to Cloud v2 (#246, khaliqgant, 2026-09-09)

### Changed

- test(sdk): expand actionable-message pattern to other lint pins (#228 followup) (#379, kjgbot, 2026-09-12)
- test(sdk): expand verb-field-lint&#39;s missing-sample message with actionable fix (#228) (#371, kjgbot, 2026-09-12)
- drive: cloud run 6afd5cb8 (#364, kjgbot, 2026-09-12)
- drive: cloud run f919b524 (#363, kjgbot, 2026-09-12)
- spec(rfc-0001): specify the wake-time context contract (gate 2) (#251, kjgbot, 2026-09-10)
- docs(scoreboard): gate 7 is AMBER — #227 landed the suite it was waiting on (#240, kjgbot, 2026-09-10)

### Fixed

- fix(sdk): pass approval-bypass flags on agent-mode CLI invocations (#381, kjgbot, 2026-09-12)
- fix(guard): allow missing CLIs in lens-cli-parity-check under GHA (#383, kjgbot, 2026-09-12)
- fix(review-gate): structure lens emits verdict, gate can pass (#255) (#378, kjgbot, 2026-09-12)
- fix(drive-local): report runs the acceptance argv, not just prints DoD (#271) (#375, kjgbot, 2026-09-12)
- fix(review-gate): unify lens registry across pre-swarm and post-push swarm (#218) (#374, kjgbot, 2026-09-12)
- fix(sdk,surface): thread cwd through f.agent → worker-cli.spawn (#357) (#358, kjgbot, 2026-09-12)
- fix(scripts): resolve import/intersection/mapped types in JSON Schema walker (#356, kjgbot, 2026-09-12)
- fix(drive-local): declare acceptance inputs as immutable (#284) (#294, miyaontherelay, 2026-09-10)
- fix(cli): accept --local-agent on YAML agent runs (#274) (#293, miyaontherelay, 2026-09-10)
- fix(review-swarm): safe terminal diagnostics with legacy fallback (supersedes #283) (#290, kjgbot, 2026-09-10)
- fix(review-swarm): wrapper guard + rebased #285 with Bugbot fixes (#289, kjgbot, 2026-09-10)
- fix(review-swarm): validate candidate without self-judging (#265, khaliqgant, 2026-09-10)
- fix(observer-link): split mint and dashboard hosts, extend grace to 5s (#286, kjgbot, 2026-09-10)
- fix(drive-local): enforce scope and selected package acceptance (#244, kjgbot, 2026-09-10)
- fix(docs): clarify inline model behavior without project config (#280, kjgbot, 2026-09-10)
- fix(cli): make help and single-step summaries readable (#279, kjgbot, 2026-09-10)
- fix(daemon): bind the unix socket outside the data dir at a short hashed path (#262) (#268, kjgbot, 2026-09-10)
- fix(preflight): inline named-agent model without flows.json (#263) (#266, kjgbot, 2026-09-10)
- fix(review-swarm): make the wait step&#39;s timed&#95;out sentinel reachable (#258, kjgbot, 2026-09-10)
- fix(review-swarm): give the lens retry budget a delay that can span a 60s backoff (#259, kjgbot, 2026-09-10)
- fix(kernel): stop swallowing a journal scan error into wake&#95;context: None (D1) (#252, kjgbot, 2026-09-09)
- fix(local): preserve journal connections through downstream execution (#250, kjgbot, 2026-09-09)
- fix(review-swarm): require the verdict marker as the transcript&#39;s final line (#248, kjgbot, 2026-09-09)

## [2.0.9] - 2026-09-08

No merged pull requests. See the [release](https://github.com/AgentWorkforce/flows/releases/tag/v2.0.9).

## [2.0.8] - 2026-09-08

### Added

- feat(sdk): make f.agent real, fix cross-package flow-handle identity, TS quickstart (#243, khaliqgant, 2026-09-08)

## [2.0.6] - 2026-09-08

### Added

- feat(publish): add the darwin-arm64 runtime package (#241, khaliqgant, 2026-09-08)
- feat(daemon): connection-file handshake and CLI attach-or-spawn (#239, khaliqgant, 2026-09-08)
- feat(publish): unscoped relayflows CLI package (#237, khaliqgant, 2026-09-08)
- feat: declare and journal step placement with workspace pins (#225) (#227, kjgbot, 2026-09-08)
- feat(workflows): restack-verify — the post-merge gate, as a relayflow (#230, kjgbot, 2026-09-08)
- feat(memory): journal step-declared packs with exact resume accounting (#221, kjgbot, 2026-09-07)
- feat(kernel): durable channels with acknowledged delivery and crash replay (#215, kjgbot, 2026-09-07)

### Changed

- Add local relayflow launcher and execute backlog F8b (#231, kjgbot, 2026-09-08)
- style(review-swarm): align the RELAY&#95;WORKSPACE&#95;KEY presence check (#236, kjgbot, 2026-09-08)
- drive: cloud run a7041b3d (#226, kjgbot, 2026-09-08)
- drive: cloud run e8f72867 (#234, kjgbot, 2026-09-08)
- docs: human-friendly README + three v2 relayflow use-case examples (#233, khaliqgant, 2026-09-07)
- refactor(kernel): address durable channel maintainability review (#216, kjgbot, 2026-09-07)

### Fixed

- fix(review-swarm): make the auth gate actually validate, and fingerprint the key (#232, kjgbot, 2026-09-08)
- fix(review-swarm): print why the swarm failed, not just that it did (#235, kjgbot, 2026-09-08)
- fix(review-gate): derive the lens verdict from its own Blockers section (#229, kjgbot, 2026-09-08)
- fix(sdk): pin &#96;memory&#96; in STEP&#95;COMMON&#95;FIELDS — main&#39;s suite is red (#223, kjgbot, 2026-09-07)
- fix(workflows): drive sync guard still required the pre-#205 sdk/ path (#211, kjgbot, 2026-09-06)

## [2.0.1] - 2026-09-06

### Added

- feat(cli): run authored flows with direct input (#140, kjgbot, 2026-09-04)
- feat(sdk): flows tick start — keep a scheduled relayflow firing (#157, kjgbot, 2026-09-04)
- feat(sdk): settle data and code gate contract (#139, kjgbot, 2026-09-04)
- feat(surface): add unpublished authored contract foundation (#134, kjgbot, 2026-09-04)
- feat(sdk): declare agent CLI and model with fail-closed checks (#136, kjgbot, 2026-09-03)
- feat(kernel): add durable run cancellation (#142, kjgbot, 2026-09-03)
- feat(sdk): compile structured outputs to json&#95;schema (#133, kjgbot, 2026-09-03)
- feat(release): build verified Cloud v2 runtime artifact (#131, kjgbot, 2026-09-02)
- feat(gate2): real Claude analyzer completes hn-monitor analyze-story (#130, kjgbot, 2026-09-02)
- feat(factory): concurrent Claude Code authoring driver over BACKLOG queue (#126, kjgbot, 2026-09-01)
- feat(sdk): expose wake&#95;context to agent CLIs via RELAYFLOW&#95;WAKE&#95;CONTEXT (#125, kjgbot, 2026-09-01)
- feat(sdk): AgentWorker promotes CLI JSON output for json&#95;schema verification (#124, kjgbot, 2026-09-01)
- feat(preswarm): 3-lens pre-swarm check as a relayflow (#123, kjgbot, 2026-09-01)
- feat(kernel): trigger-plane liveness sweep — RFC-0001 gate 2 done-when (#122, kjgbot, 2026-09-01)
- feat(cli): flows hn-monitor start — CLI-inlined proactive workload for gate 2 (#120, kjgbot, 2026-09-01)
- feat(sdk): dir-watcher poller — non-provider 2nd workload for gate 2 (Track E redo) (#95, kjgbot, 2026-08-31)

### Changed

- drive: cloud run b9742721 (#207, kjgbot, 2026-09-06)
- docs(next): point drive runs at #174 instead of human-blocked work (#210, kjgbot, 2026-09-06)
- ci: publish versioned packages with verified tarballs and OIDC (#206, miyaontherelay, 2026-09-06)
- refactor(layout): move sdk/ and surface/ under packages/ (#205, kjgbot, 2026-09-06)
- chore(publish): make the v2 packages publishable — Apache-2.0, LICENSE, no file: deps (#204, kjgbot, 2026-09-06)
- docs(next): retarget NEXT.md at the one thing blocking the review gate (#194, kjgbot, 2026-09-06)
- drive: cloud run 1ffd2aee (#200, kjgbot, 2026-09-06)
- drive: cloud run 4a2b7768 (#202, kjgbot, 2026-09-06)
- drive: cloud run 9047abc3 (#203, kjgbot, 2026-09-06)
- docs(rfc): record the Lead&#39;s merge-rail amendment as settled decision #16 (#193, kjgbot, 2026-09-06)
- test(kernel): a resumed run must dispatch the ORIGINAL wake context (#192, kjgbot, 2026-09-05)
- ci: run the artifact workflow on push to main (#191, kjgbot, 2026-09-05)
- test(sdk): capture the child stderr these tests deliberately provoke (#156) (#190, kjgbot, 2026-09-05)
- docs(scoreboard): the gate 2 row was wrong in both directions (#167) (#188, kjgbot, 2026-09-05)
- test(sdk): restore the four authored-flow cases dropped in #140 (#166) (#184, kjgbot, 2026-09-05)
- test(sdk): stop the hn-monitor async-error test racing its own loop (#179) (#181, kjgbot, 2026-09-05)
- test(kernel): dump daemon-side state when a dispatch never arrives (#174) (#178, kjgbot, 2026-09-05)
- test(kernel): bound protocol reads so a missing frame fails instead of hanging (#174) (#175, kjgbot, 2026-09-05)
- build(sdk): route npm test through scripts/test.sh (split from #165) (#170, kjgbot, 2026-09-05)
- drive: cloud run fb9fce40 (#164, kjgbot, 2026-09-04)
- ci: let the SDK suite run where no model is reachable (#159, kjgbot, 2026-09-04)
- ci: stop routing CI&#39;s cargo through the sandbox wrapper (#154, kjgbot, 2026-09-04)
- ci: run the kernel and full SDK suites (#153, kjgbot, 2026-09-03)
- ops(next): point the autonomous tick at the CI coverage gap (#152, kjgbot, 2026-09-03)
- kernel: dispatch runnable steps in parallel (#137, kjgbot, 2026-09-03)
- examples(research): fan-out research relayflow on flows v2, with headless CLI adapters (#150, khaliqgant, 2026-09-03)
- docs(state): gate 2 evidence citation — remains AMBER, GREEN reserved for Khaliq (#121, kjgbot, 2026-09-01)
- drive: cloud run 88aaba35 (#53, kjgbot, 2026-08-30)
- drive: cloud run 4a4a60b7 (#19, khaliqgant, 2026-08-30)
- drive: cloud run 29028b32 (#50, khaliqgant, 2026-08-30)
- test: assert a proportion of actionable entries, not a count (#51, khaliqgant, 2026-08-30)
- drive: cloud run a983d1de (#48, khaliqgant, 2026-08-30)
- drive: cloud run 14596780 (#47, khaliqgant, 2026-08-30)
- drive: cloud run 8d49cf65 (#45, khaliqgant, 2026-08-29)
- drive: cloud run 7887ca34 (#42, khaliqgant, 2026-08-29)
- drive: cloud run 4f3ba99b (#41, khaliqgant, 2026-08-29)
- gate 3: guard the canonical spec&#39;s shape, not just its commands (#37, khaliqgant, 2026-08-29)
- gate 2: pin the dispatch-ordering contract, and the path to proving execution (#36, khaliqgant, 2026-08-29)
- drive: cloud run e01975c3 (#35, khaliqgant, 2026-08-29)
- drive: cloud run b754df4d (#34, khaliqgant, 2026-08-29)
- gate 3: handle a malformed backlog without crashing (#30, khaliqgant, 2026-08-29)
- gate 3: refuse a work package that scopes files which do not exist (#28, khaliqgant, 2026-08-29)
- drive: cloud run a4980bfe (#23, khaliqgant, 2026-08-29)
- drive: cloud run e1d7225d (#18, khaliqgant, 2026-08-29)
- gate 3: stop listing backticked prose as files in scope (#22, khaliqgant, 2026-08-29)
- gate 3: snapshot the backlog once, and prove the steps agree (#21, khaliqgant, 2026-08-29)
- drive: cloud run fb9528bb (#20, khaliqgant, 2026-08-29)
- drive: cloud run a1055874 (#16, khaliqgant, 2026-08-29)
- drive: cloud run b4e2c3fb (#15, khaliqgant, 2026-08-29)
- drive: cloud run 35c4df23 (#14, khaliqgant, 2026-08-28)
- drive: WP-13: Fix SDK test failures from sandbox environment gaps (#13, khaliqgant, 2026-08-28)
- Repair flows run/resume lifecycle and supersede PRs #9 and #11 (#12, khaliqgant, 2026-08-28)
- WP-4 — flows check preflight (covenant 2) (#8, khaliqgant, 2026-08-28)
- regressions: relaycast workspace-key repair answers an untyped 500 (#6, khaliqgant, 2026-08-27)
- flow/drive f59e279 08271341 (#7, khaliqgant, 2026-08-27)
- regressions: red/green flows for the 2026-08-27 platform bugs (dormant until gates 2+6) (#5, khaliqgant, 2026-08-27)
- drive: # NEXT — single highest-priority work package (#4, khaliqgant, 2026-08-27)
- flow/de vendor wrapper e715601 (#3, khaliqgant, 2026-08-27)
- Close Gate 1 deterministic crash-resume rung (#2, khaliqgant, 2026-08-27)
- gate1: kernel + sdk skeletons (bootstrap relayflow output) (#1, khaliqgant, 2026-08-27)

### Fixed

- fix(publish): make the release-tooling fixture hermetic (#209, kjgbot, 2026-09-06)
- fix(review-swarm): install the CLI the gate runs (#198, kjgbot, 2026-09-06)
- fix(kernel): a worker-reported failure must journal why, not just its label (#196, kjgbot, 2026-09-06)
- fix(sdk): report the missing done(), not the step the author awaited (#183) (#187, kjgbot, 2026-09-05)
- fix(kernel): adopt only a journal that resume can actually use (#185) (#186, kjgbot, 2026-09-05)
- fix(kernel): release an event claim when a panic unwinds past it (#173) (#182, kjgbot, 2026-09-05)
- fix(cli): a running run is not a protocol error (#179) (#180, kjgbot, 2026-09-05)
- fix(kernel): stop the claim repair from stealing an in-flight claim (#160) (#171, kjgbot, 2026-09-05)
- fix(kernel): resume adopts a real journal whose registry row is missing (#174) (#177, kjgbot, 2026-09-05)
- fix(gate): make the review-swarm scripts executable (#172, kjgbot, 2026-09-05)
- fix(kernel): a dead leased attempt serves no retry delay (#158, kjgbot, 2026-09-04)
- fix(sdk): lower trigger keys to the kernel dialect, and add a scheduled trigger (#151, kjgbot, 2026-09-03)
- fix(sdk): refuse fields outside each step verb schema (#138, kjgbot, 2026-09-03)
- fix(scripts): actually pin runs to the canonical workspace, and print the observer link (#146, khaliqgant, 2026-09-03)
- fix(sdk): build kernel + restore fixture +x before npm test (unblocks drive loop, replaces #64/#65/#68) (#69, kjgbot, 2026-08-30)
- fix: build outside the propagated tree — this is the silent file loss (#38, khaliqgant, 2026-08-29)
- fix(drive): sync materializes the repo instead of assuming a clone (#10, khaliqgant, 2026-08-28)
