# zendesk-reschedule-outreach

When deliveries are rescheduled, Ops hands CX a sheet of orders. This flow notifies every affected brand and retailer through Zendesk, after a supervisor approves the batch:

1. **Read** the sheet (`csvPath`, or `orders` inline).
2. **Group** orders so each brand or retailer contact gets one message per company, listing all of that company's orders.
3. **Fill** the brand or retailer template. There's no LLM in this flow: what the approver sees is exactly what gets sent. Rows missing an order number, company, or delivery date are recorded as failed and never sent.
4. **Ask** the approver once (`f.human`). The question shows the recipients, a sample of each template, and every order that can't be notified (e.g. no contact email).
5. **On "yes"**: for each contact and company, `f.zendesk.tickets.write` creates a ticket addressed to the contact by email. The first comment is public by default, so Zendesk emails it and replies come back into that ticket. With `publicComment: false`, it is an internal note and no requester email is expected.
6. **Write** a results CSV with one row per order notification: `sent` (with the ticket id and URL) or `failed` (with the reason). Cells that start with `=`, `+`, `-` or `@` get a leading `'` so a spreadsheet never runs them as formulas.

The results CSV also stores a SHA-256 fingerprint of each rendered recipient message and its source orders, and retains confirmed rows from earlier batches. A later run using the same `resultsPath` reuses confirmed ticket IDs and excludes those recipients from its approval request. Only changed or previously failed messages are eligible to send. Mock receipts are never counted as live sends, and rehearsals retain earlier live receipts. Older result fingerprints are migrated when the template includes `{{orders}}` and the saved order numbers match. A result file with sent rows but no fingerprint column, or an older custom template without `{{orders}}`, stops for manual ticket reconciliation rather than risking a duplicate or missed notice. Keep this file in persistent storage shared by runs; deleting it removes cross-run protection. Do not start two runs against the same results path at once. Crash/resume within one run is protected separately by the journal and Zendesk's ticket-create idempotency key.

Sheets and results move in 32 KiB chunks, so `f.run`'s 64 KiB output tail and the per-argument size limit never truncate them. Sheets up to 8 MiB and cumulative results up to 64 MiB are accepted. The flow estimates the complete results size before approval and stops before sending if the next batch would exceed the receipt limit. If the sheet changes while it is being read, even to another file of the same size, the run stops before asking for approval; re-run it once the sheet is final. Each run writes its results to its own `<resultsPath>.<uuid>.partial` file, at fixed offsets so a retried step can't duplicate bytes, and then renames it into place. If `resultsPath` is a symlink, the initial receipt read follows its target, so those receipts can exclude recipients from approval; the final rename replaces the symlink itself with the results file. Use a regular file on persistent storage to keep receipt history unambiguous.

Each ticket write is a journaled effect, so resuming a run never sends a message twice. If a write fails, the run stops; fix the cause and `flows resume` continues with the messages that haven't been sent.

## Input

| Field | Required | Meaning |
|---|---|---|
| `approver` | yes | Who approves the batch. |
| `csvPath` | one of these | CSV with `order_number, brand, retailer, original_delivery_date, new_delivery_date, brand_contact_name, brand_contact_email, retailer_contact_name, retailer_contact_email`. See `orders.sample.csv`. |
| `orders` | one of these | The same rows as JSON. |
| `templates` | no | `{ brand?: {subject, body}, retailer?: {subject, body} }` with `{{name}}`, `{{company}}`, `{{count}}` and `{{orders}}` placeholders. |
| `resultsPath` | no | Default `zendesk-outreach-results.csv`. A relative `.csv` path with no `..` segment on persistent storage; missing directories are created. The run stops if it resolves to the order sheet itself. Reuse this path on reruns. |
| `tag` | no | An extra Zendesk tag. Every ticket already gets `delivery-reschedule` and `reschedule-brand` or `reschedule-retailer`. |
| `publicComment` | no | Defaults to `true`, which emails the requester through Zendesk. Set `false` to create an internal note instead. |

## Rehearse without sending

```sh
export RELAYFLOWS_ZENDESK_MOCK=1   # keep it set for answer and resume too
flows run zendesk-reschedule-outreach.flow.ts \
  --input '{"csvPath":"orders.sample.csv","approver":"cx-lead"}'
# exits 3: parked on the approval question, and prints the exact answer command
flows answer --data-dir .relayflowd <run> <wait> yes   # <wait> as printed, e.g. human-3
flows resume --data-dir .relayflowd <run>
```

The wait id depends on how many chunks the sheet takes to read, so copy it from the `PARKED` line rather than guessing. `flows resume` starts a new process, and its ticket writes read `RELAYFLOWS_ZENDESK_MOCK` again. If the variable is not set for `resume`, the writes take the live path.

With the mock on, each would-be Zendesk request is saved under `.relayflowd/mock-writeback/zendesk/`.

## Send for real

You need:
- **Zendesk connected** to your Agent Relay workspace.
- **A relayfile mount** containing `zendesk/`, with its path in `RELAYFILE_MOUNT_PATH`. `flows run --cloud` checks the integration for you.
- **`@relayfile/adapter-zendesk` with inline `requester` support** running in Cloud (relayfile-adapters PR #336). Older versions drop `requester`, and the ticket is then addressed to the connected API user instead of the contact.
- **The Zendesk trigger "Notify requester of new proactive ticket"** turned on. It's on by default, and it's what emails the first public comment.

For the first live run, put your own inboxes in the contact columns.
