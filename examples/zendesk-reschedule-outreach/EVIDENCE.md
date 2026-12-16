# Zendesk delivery-reschedule outreach proof of concept

Date: 2026-12-16. All addresses in `orders.sample.csv` use `.example`; the local runs below made no live Zendesk call. The production test further below used only Agent Relay's Zendesk and synthetic orders.

Source: `AgentWorkforce/flows` PR #723 and `AgentWorkforce/flows-cookbook` PR #1.

Literal commands and captured, redacted output for the current verification pass are in [`proof/verification.txt`](proof/verification.txt). The earlier local regression notes below were exploratory checks whose original command output was not retained; they are context, not a reproducible verification gate.

- `npm run typecheck:examples --prefix packages/surface` passed on flows head `d74fb3e6`.
- Local Relayflows run `01M9ZCG7DHPHR5JCVQ4M19EXHJ` parked at `human-5`. The approval question listed four recipients, showed rendered brand and retailer samples, and identified order 1004's missing retailer email. Mock write file count before approval: zero.
- After `flows answer ... yes` and `flows resume`, that run completed with four mock Zendesk ticket writes. The results CSV had one `failed` row with reason `no retailer contact email on file` and the grouped orders shared ticket IDs.
- Fresh mock run `01M9ZCH19YW5GHHCV4T2S81XG5` completed with no approval and no new mock writes. After an intervening different input, run `01M9ZCHCTW4GNP42WK7ZY93VXB` also reused the earlier confirmations.
- A live-mode run with a dummy empty Zendesk mount, `01M9ZCGWK2MJ5NWT1PKBF21E8M`, parked at approval despite the mock history. It was **not approved or resumed**. This checked that mock receipts cannot suppress live sends without contacting Zendesk.

At this stage, delivery and same-ticket replies still needed live evidence. The production test below records the later Zendesk-side checks and their limits.

## Later review regressions

- A synthetic pending receipt threw from the Zendesk helper after approval. The exception propagated, and no result checkpoint was written. This tests flow control, not a real journal resume.
- A 9 MiB local file was rejected by the 8 MiB input limit and accepted by the 64 MiB result limit (`input_limit_rejects true results_limit_accepts true`).
- With a constant custom template, order A1 was sent in mock mode; order A2 rendered the same subject and body but still parked for separate approval because the order identities differ.
- An inline row missing `new_delivery_date` produced two `failed` rows and no Zendesk write.
- A results CSV using the previous fingerprint format for the default template was reused without a new write. An old custom template omitting `{{orders}}` stopped before approval for manual reconciliation.
- A five-part public-comment receipt did not satisfy a requested internal note: the new run parked at approval for the note.
- A pre-upgrade receipt for order `-123` and company `+Brand` was reused without another send after CSV formula escaping.
- An old constant-template receipt for order A1, followed by current orders A1 and A2, stopped before approval for manual reconciliation.
- A synthetic results ledger of 67,108,564 bytes, just under the 64 MiB read limit, projected an oversized next checkpoint and returned `needs_human` with zero approvals and zero writes.

## Production test attempt (2026-12-16)

The direct user changed the proof target to production, and Khaliq authorized an Agent Relay-owned test on `agentrelay.zendesk.com`. The production Nango connection was verified read-only against that subdomain and an Agent Relay admin account. No Nabis or personal Gmail connection was used in this test.

- Input: `cli/prod-orders.csv` contains only invented orders `POC-9001`, `POC-9002`, and `POC-9003`. The first two share Demo Brand and Demo Retailer. The recipients are `nabis-test-1@agentrelay.com` and `nabis-test-2@agentrelay.com`; the third row lacks both contacts.
- `node --experimental-strip-types live-proof.mjs preview` evaluated the authored flow body with a local harness. It returned `verdict declined`, one approval prompt, and **zero** Zendesk writes. [`proof/prod-preview.txt`](proof/prod-preview.txt) lists exactly two grouped public messages, each with both shared orders, and identifies both missing-contact failures. The SHA-256 of that exact preview was copied to the harness approval file before the send attempt.
- The first `send` attempt timed out during its first Zendesk ticket create, before a receipt was returned. No results CSV was written. Writes stopped until reconciliation. The Nango `op` lookup temporarily timed out; Khaliq restored it. A read-only `GET /api/v2/tickets.json` then returned **one ticket total, no Demo Brand or Demo Retailer ticket, and no next page**. Zendesk search returned 403 for a missing `read` scope, so the complete ticket list was used. This established that the timed-out attempt had left no synthetic test ticket.
- The same approved input was then sent once at 2026-12-16 19:58 UTC. It created [brand ticket 2](https://agentrelay.zendesk.com/agent/tickets/2) for `nabis-test-1@agentrelay.com` (requester ID `56759115294996`, create audit `56759115312020`) and [retailer ticket 3](https://agentrelay.zendesk.com/agent/tickets/3) for `nabis-test-2@agentrelay.com` (requester ID `56759151025300`, create audit `56759151043476`). Both ticket reads confirmed the `delivery-reschedule` tag and an open status. Both first comments are public (`56759115312148` and `56759151043604`).
- Each create audit contains a `Notification` event addressed to its ticket requester: event `56759115313684` on ticket 2 has recipient ID `56759115294996`; event `56759151045140` on ticket 3 has recipient ID `56759151025300`. Ticket 3's notification template uses `{{ticket.latest_public_comment_html}}`, which includes the rendered public comment. This is Zendesk-side evidence that the outbound notification was generated for each intended test contact. The test inboxes were not accessible, and the audit does not provide SMTP delivery confirmation.
- [`proof/prod-results.csv`](proof/prod-results.csv) has four `sent` lines: each of the two shared orders maps to ticket 2 for the brand and ticket 3 for the retailer. It has two `failed` lines for order `POC-9003`, one per missing contact, with explicit reasons.
- A second invocation against the **same** `prod-results.csv` returned `success`, zero approval prompts, and **zero Zendesk writes**. A subsequent complete ticket list returned three tickets total: the original unrelated ticket and exactly the two synthetic tickets 2 and 3. There is no duplicate test ticket.
- A simulated requester reply was posted through the Zendesk API to ticket 2 with requester author ID `56759115294996`. A follow-up comments read showed a second public comment, ID `56759411360788`, by that requester on **ticket 2**.
- A later one-process check loaded the production Nango key once in memory, read both existing tickets and audits, and posted the single missing simulated requester reply on **ticket 3**. Its second public comment is ID `56760167378836`, authored by requester `56759151025300`. Ticket 2 retained exactly its original two comments, while ticket 3 went from one to two. The complete ticket list still had three tickets total and exactly the two synthetic ticket IDs `2` and `3`; no new ticket was created and the batch was not rerun. The exact redacted output is in [`proof/final-existing.json`](proof/final-existing.json). These API replies prove same-ticket threading, not an inbound email reply path.

The live run used `cli/live-proof.mjs`, which evaluates the authored flow body against the production Nango Zendesk proxy. It does not exercise the journaled or hosted Relayflows runtime and therefore has no Relayflows live run ID. The production key was loaded in memory from 1Password on `kjg-lap`; it was never printed, logged, or committed. Both PRs remain on `merge-train:hold`; there has been no deployment or merge.

## Review regression after the live run

- A pre-fingerprint results CSV with a confirmed `sent` row stopped with `needs_human`, zero approval prompts, and zero Zendesk writes: `Stopped: existing sent results lack fingerprints; reconcile their Zendesk tickets before reusing this resultsPath.`
- The revised flow still reran the production results path with `success`, zero approval prompts, and zero Zendesk writes.
- `npm run typecheck:examples --prefix packages/surface` passed.

## Whitespace receipt regression

CodeRabbit identified that the results reader trimmed saved inline order IDs. The shared flow now preserves result-cell values while leaving CSV sheet-input trimming intact. For a legacy fingerprint created before this fix, migration also accepts the older trimmed receipt representation when the rendered template includes `{{orders}}`; a distinct unpadded order still requires a new send. The checked-in [`proof/synthetic-whitespace.mjs`](proof/synthetic-whitespace.mjs) uses only mock Zendesk writes and temporary local files. Its literal commands and captured output are in [`proof/verification.txt`](proof/verification.txt): current padded receipt survived another batch and reran with zero writes; a legacy padded receipt did the same; sheet input still trimmed; a distinct unpadded order generated two new mock writes.
