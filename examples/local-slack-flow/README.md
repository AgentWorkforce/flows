# Slack in, local flow out

Already signed in to the Flows CLI with Slack connected? Unzip this example and run:

```sh
cd local-slack-flow
npm ci
npm start
```

Enter your Slack channel name when asked, for example `test-channel`.
The launcher uses your **existing Flows login and active workspace**, finds the
channel and starts its local connection. No workspace IDs, copied tokens,
environment variables or separate Relayfile commands.

If it cannot match your Slack account automatically, it prints a one-time pairing
message to paste into that channel. It remembers the result for later starts.

When it says **Ready**, post:

```text
local-data-request: synthetic total
```

The demo queries a local synthetic file, runs your local Codex CLI and replies in
the same Slack thread with **3 synthetic rows; total 42**. Keep the terminal open;
Ctrl+C stops the listener and its local connection. Next time, run `npm start`.
To skip the channel question: `npm start -- --channel test-channel`.

You need Node 22+ and a signed-in Codex CLI. The demo uses `gpt-6-sol`; change the
`cli` and `model` in `data-request.flow.ts` if you use another local agent.
Replace that file's demo query/agent logic with your existing data-request flow.
Slack text is passed as `input.request`, never interpreted as a shell command.

Execution and journals stay local. Hosted Relayfile carries Slack messages and
replies; the agent CLI still calls its configured model provider. The example
isolates Cloud run credentials so local runs are not mirrored automatically.
Only the explicit result summary goes back to Slack.

See [DETAILS.md](DETAILS.md) for the original manual setup, failure recovery,
duplicate handling and verification evidence. No Slack messages are sent by the
launcher itself; it runs the flow only for an authorized incoming request.
