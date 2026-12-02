# UC2: deferred provider push and explicit inbox acknowledgement

This explains the existing take at
`AgentWorkforce/relay@89547eac169d3833d2db6c9cac298fe2b649d2d0`; it does not
replace its captured results or claim a successful provider-push retry.

`uc2-run.txt` separates stdout (final report) from stderr (diagnostics). Their
file order is not a timestamped transition history. The provider diagnostic
and the final SDK receipt report different operations:

1. The installed locked dependency `@relaycast/engine@12.16.0`,
   `dist/routes/deliveryRouting.js`, `routeOneDeliveryOutcome`, logs
   **provider not delivery-ready; delivery deferred** when the provider
   connection is not ready to push to that agent. Its code leaves the delivery
   row queued and records a dispatch retry. The message remains available
   through the durable inbox. This is not evidence that provider push succeeded.
2. The pinned demo's
   [receive function](https://github.com/AgentWorkforce/relay/blob/89547eac169d3833d2db6c9cac298fe2b649d2d0/demos/nabis-intake/agent.mjs#L34)
   polls `agent.inbox.list()`, checks the message's sender/case/stage, then
   explicitly calls `agent.inbox.ack({ inboxItemId: item.id })`. It refuses
   unless that call is supported and returns SDK state `read`.
3. The pinned
   [SDK inbox implementation](https://github.com/AgentWorkforce/relay/blob/89547eac169d3833d2db6c9cac298fe2b649d2d0/packages/sdk/src/messaging/relaycast.ts#L602)
   calls the recipient delivery-ack API. The engine dependency's
   `dist/routes/delivery.js` POST `/deliveries/:id/ack` uses its owned-delivery
   acknowledgement transition; `dist/engine/delivery.js`, `ackDelivery`,
   transitions the row to terminal `acked`.
4. The pinned
   [SDK normalizer](https://github.com/AgentWorkforce/relay/blob/89547eac169d3833d2db6c9cac298fe2b649d2d0/packages/sdk/src/messaging/normalize.ts#L574)
   maps canonical `acked` to SDK `read`. The captured `read` is this explicit
   acknowledgement result, not a successful provider-push receipt or a live
   human read receipt. The raw wire transition response was not separately
   captured; this interpretation uses the pinned implementation and the final
   SDK receipt asserted by the demo.

The exact recorded DM IDs correlate as follows:

| Handoff | Message ID | Same delivery ID in deferred-push diagnostic and final SDK receipt | Final SDK state |
| --- | --- | --- | --- |
| Router → researcher | `253794915159166976` | `del_253794915159166977` | `read` |
| Researcher → CRM drafter | `253794915494711296` | `del_253794915494711297` | `read` |
| CRM drafter → reviewer | `253794915868004352` | `del_253794915868004353` | `read` |
| Reviewer → router | `253794916161605632` | `del_253794916161605633` | `read` |

The literal correlation command and passing output are in
`deferred-delivery-trace.txt`. This supports **four DM handoffs explicitly
acknowledged through inbox polling**. It does not establish an ordering of
individual log entries or that every notification reached a terminal state.

The six other deferred delivery IDs concern the shared review and its reply
notifications. Their acknowledgement completion is **not captured or claimed**.
The pinned
[observe function](https://github.com/AgentWorkforce/relay/blob/89547eac169d3833d2db6c9cac298fe2b649d2d0/demos/nabis-intake/agent.mjs#L85)
polls channel history with `agent.messages.list(channel)` and creates a reply;
it makes no explicit inbox-ack call. The orchestrator then reads the thread
and checks each reply ID and author. That proves both scripted viewers saw the
shared post through channel history and their replies exist in its thread.
It proves neither provider-push completion nor acknowledgement of those
notification deliveries. No extra delivery-ready connection or retry step was
enabled for this take.
