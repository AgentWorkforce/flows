# zendesk-reschedule-outreach

When deliveries are rescheduled, Ops hands CX a sheet of orders. This flow notifies every affected brand and retailer through Zendesk, after a supervisor approves the batch:

1. **Read** the sheet (`csvPath`, or `orders` inline).
2. **Group** orders so each brand or retailer contact gets one message listing all of their orders.
3. **Fill** the brand or retailer template. There's no LLM in this flow: what the approver sees is exactly what gets sent.
4. **Ask** the approver once (`f.human`). The question shows the recipients, a sample of each template, and every order that can't be notified (e.g. no contact email).
5. **On "yes"**: for each contact, `f.zendesk.tickets.write` creates a ticket addressed to the contact by email, with the message as a public first comment. Zendesk emails it, and replies come back into that ticket.
6. **Write** a results CSV with one row per order notification: `sent` (with the ticket id and URL) or `skipped` (with the reason).

Each ticket write is a journaled effect, so resuming a run never sends a message twice. If a write fails, the run stops; fix the cause and `flows resume` continues with the messages that haven't been sent.

## Input

| Field | Required | Meaning |
|---|---|---|
| `approver` | yes | Who approves the batch. |
| `csvPath` | one of these | CSV with `order_number, brand, retailer, original_delivery_date, new_delivery_date, brand_contact_name, brand_contact_email, retailer_contact_name, retailer_contact_email`. See `orders.sample.csv`. |
| `orders` | one of these | The same rows as JSON. |
| `templates` | no | `{ brand?: {subject, body}, retailer?: {subject, body} }` with `{{name}}`, `{{company}}`, `{{count}}` and `{{orders}}` placeholders. |
| `resultsPath` | no | Default `zendesk-outreach-results.csv`. |
| `tag` | no | An extra Zendesk tag. Every ticket already gets `delivery-reschedule` and `reschedule-brand` or `reschedule-retailer`. |

## Rehearse without sending

```sh
RELAYFLOWS_ZENDESK_MOCK=1 flows run zendesk-reschedule-outreach.flow.ts \
  --input '{"csvPath":"orders.sample.csv","approver":"cx-lead"}'
# exits 3: parked on the approval question
flows answer --data-dir .relayflowd <run> human-2 yes
flows resume --data-dir .relayflowd <run>
```

With the mock on, each would-be Zendesk request is saved under `.relayflowd/mock-writeback/zendesk/`.

## Send for real

You need:
- **Zendesk connected** to your Agent Relay workspace.
- **A relayfile mount** containing `zendesk/`, with its path in `RELAYFILE_MOUNT_PATH`. `flows run --cloud` checks the integration for you.
- **`@relayfile/adapter-zendesk` with inline `requester` support** running in Cloud (relayfile-adapters PR #336). Older versions drop `requester`, and the ticket is then addressed to the connected API user instead of the contact.
- **The Zendesk trigger "Notify requester of new proactive ticket"** turned on. It's on by default, and it's what emails the first public comment.

For the first live run, put your own inboxes in the contact columns.
