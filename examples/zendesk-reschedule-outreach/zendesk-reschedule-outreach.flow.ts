// zendesk-reschedule-outreach — notify brands and retailers about rescheduled
// deliveries through Zendesk, after a supervisor approves the batch.
//
// Ops moves the delivery dates and hands CX a sheet. This flow reads that sheet,
// groups orders so each brand or retailer contact gets one message listing all
// of their orders, fills the brand or retailer template, and asks the approver
// once with the recipients, a sample of each template, and every order it cannot
// notify. Only after a "yes" does it create one Zendesk ticket per contact,
// addressed to that contact by email, with the message as a public first
// comment. Zendesk emails it, and replies come back into the same ticket.
//
// No LLM is involved: the messages are templates over the sheet, so what the
// approver sees is exactly what is sent. Each ticket write is a journaled
// effect, so a resumed run never sends the same message twice.
//
//   flows run examples/zendesk-reschedule-outreach/zendesk-reschedule-outreach.flow.ts \
//     --input '{"csvPath":"orders.csv","approver":"cx-lead"}'
//   flows answer <run> human-1 yes      # the supervisor approves
//   flows resume <run>
//
// Needs a relayfile mount with Zendesk connected (RELAYFILE_MOUNT_PATH), or
// RELAYFLOWS_ZENDESK_MOCK=1 to rehearse without sending. See README.md.

import { flow } from "@relayflows/surface";

export interface Order {
  order_number: string;
  brand: string;
  retailer: string;
  original_delivery_date: string;
  new_delivery_date: string;
  brand_contact_name?: string;
  brand_contact_email?: string;
  retailer_contact_name?: string;
  retailer_contact_email?: string;
}

interface Template { subject: string; body: string }

export interface OutreachInput {
  /** Who approves the batch before anything is sent. */
  approver: string;
  /** Path to the Ops sheet exported as CSV (local runs). */
  csvPath?: string;
  /** The same rows inline (Cloud runs, or callers that already parsed the sheet). */
  orders?: Order[];
  /** Override the default brand and retailer templates. */
  templates?: { brand?: Template; retailer?: Template };
  /** Where to write the per-order results CSV. */
  resultsPath?: string;
  /** Extra Zendesk tag added to every ticket. */
  tag?: string;
}

type Audience = "brand" | "retailer";

interface Message {
  audience: Audience;
  company: string;
  name: string;
  email: string;
  orders: Order[];
  subject: string;
  body: string;
}

interface Skipped { order_number: string; audience: Audience; company: string; reason: string }

const DEFAULT_TEMPLATES: Record<Audience, Template> = {
  brand: {
    subject: "Delivery date change for {{count}} order(s): {{company}}",
    body:
      "Hi {{name}},\n\nDue to a driver shortage, the following {{company}} order(s) could not be " +
      "delivered as scheduled. We have moved them to the dates below:\n\n{{orders}}\n\nNo action is " +
      "needed on your side. Reply to this email if a new date does not work and we will sort it out." +
      "\n\nThanks for your patience,\nCustomer Experience",
  },
  retailer: {
    subject: "Your delivery has been rescheduled: {{company}}",
    body:
      "Hi {{name}},\n\nWe are sorry: the following order(s) for {{company}} could not be delivered " +
      "as scheduled because of a driver shortage. Here are the new delivery dates:\n\n{{orders}}\n\n" +
      "Reply to this email if a new date does not work for you and we will find another time." +
      "\n\nThanks for your patience,\nCustomer Experience",
  },
};

const EMAIL = /^[^\s@,<>"]+@[^\s@,<>"]+\.[^\s@,<>"]+$/;
const TAG = /^[a-z0-9_-]{1,60}$/;
const RESULTS_PATH = /^[A-Za-z0-9_./-]{1,200}\.csv$/;
const MAX_MESSAGES = 500;

export default flow<OutreachInput>(
  "zendesk-reschedule-outreach",
  async (f, input) => {
    const resultsPath = input.resultsPath ?? "zendesk-outreach-results.csv";
    if (!input.approver || (input.tag !== undefined && !TAG.test(input.tag)) || !RESULTS_PATH.test(resultsPath)) {
      await f.run("echo 'Stopped: approver is required; tag must be lowercase [a-z0-9_-]; resultsPath must be a relative .csv path.' >&2");
      return f.done("needs_human");
    }

    const orders = input.orders ?? (input.csvPath ? parseCsv(await f.run(readFileCommand(input.csvPath))) : []);
    if (orders.length === 0) {
      await f.run("echo 'Stopped: no orders. Pass csvPath or orders.' >&2");
      return f.done("needs_human");
    }

    const templates = { ...DEFAULT_TEMPLATES, ...input.templates };
    const { messages, skipped } = plan(orders, templates);
    if (messages.length > MAX_MESSAGES) {
      await f.run(`echo 'Stopped: ${messages.length} messages exceeds the ${MAX_MESSAGES} per-run limit; split the sheet.' >&2`);
      return f.done("needs_human");
    }
    if (messages.length === 0) {
      await f.run(writeFileCommand(resultsPath, resultsCsv(skipped, [])));
      return f.done("needs_human");
    }

    const approved = await f.human(preview(orders.length, messages, skipped), { to: input.approver });
    if (!approved) return f.done("declined");

    const tags = ["delivery-reschedule", ...(input.tag ? [input.tag] : [])];
    const sent: { message: Message; ticket: string; url: string }[] = [];
    for (const message of messages) {
      const result = await f.zendesk.tickets.write({}, {
        subject: message.subject,
        requester: { email: message.email, name: message.name },
        comment: { body: message.body, public: true },
        tags: [...tags, `reschedule-${message.audience}`],
      });
      const receipt = result.receipt ?? {};
      sent.push({ message, ticket: String(receipt.created ?? receipt.id ?? receipt.externalId ?? result.path), url: String(receipt.url ?? "") });
    }

    await f.run(writeFileCommand(resultsPath, resultsCsv(skipped, sent)));
    f.done("success");
  },
);

function plan(orders: Order[], templates: Record<Audience, Template>) {
  const groups = new Map<string, Omit<Message, "subject" | "body">>();
  const skipped: Skipped[] = [];
  for (const order of orders) {
    for (const audience of ["brand", "retailer"] as const) {
      const company = order[audience]?.trim() ?? "";
      const email = (order[`${audience}_contact_email`] ?? "").trim().toLowerCase();
      const name = (order[`${audience}_contact_name`] ?? "").trim();
      const reason = !email ? `no ${audience} contact email on file`
        : !EMAIL.test(email) ? `${audience} contact email "${email}" is not a valid address`
        : !name ? `no ${audience} contact name on file`
        : "";
      if (reason) {
        skipped.push({ order_number: order.order_number, audience, company, reason });
        continue;
      }
      const key = `${audience}:${email}`;
      const group = groups.get(key) ?? { audience, company, name, email, orders: [] };
      group.orders.push(order);
      groups.set(key, group);
    }
  }
  const messages = [...groups.values()].map((group): Message => {
    const template = templates[group.audience];
    const lines = group.orders
      .map((o) => `- Order ${o.order_number} (${group.audience === "brand" ? o.retailer : o.brand}): ${o.original_delivery_date} -> ${o.new_delivery_date}`)
      .join("\n");
    const vars: Record<string, string> = { name: group.name, company: group.company, count: String(group.orders.length), orders: lines };
    const fill = (text: string) => text.replace(/\{\{(\w+)\}\}/g, (_, key: string) => vars[key] ?? "");
    return { ...group, subject: fill(template.subject), body: fill(template.body) };
  });
  return { messages, skipped };
}

function preview(orderCount: number, messages: Message[], skipped: Skipped[]): string {
  const covered = new Set(messages.flatMap((m) => m.orders.map((o) => o.order_number))).size;
  const sample = (audience: Audience) => {
    const m = messages.find((x) => x.audience === audience);
    return m ? [`--- Sample ${audience} message ---`, `To: ${m.name} <${m.email}>`, `Subject: ${m.subject}`, "", m.body, ""] : [];
  };
  return [
    `Send ${messages.length} Zendesk public replies covering ${covered} of ${orderCount} orders?`,
    "",
    "Recipients:",
    ...messages.map((m) => `- ${m.audience} ${m.company}: ${m.name} <${m.email}> (orders ${m.orders.map((o) => o.order_number).join(", ")})`),
    "",
    ...sample("brand"),
    ...sample("retailer"),
    ...(skipped.length
      ? ["Cannot be notified (fix the sheet and re-run for these):", ...skipped.map((s) => `- Order ${s.order_number} (${s.audience} ${s.company}): ${s.reason}`), ""]
      : []),
    "Approve to send all of them.",
  ].join("\n");
}

function resultsCsv(skipped: Skipped[], sent: { message: Message; ticket: string; url: string }[]): string {
  const rows = [
    ["order_number", "audience", "company", "recipient", "status", "ticket", "url", "reason"],
    ...sent.flatMap(({ message, ticket, url }) =>
      message.orders.map((o) => [o.order_number, message.audience, message.company, message.email, "sent", ticket, url, ""])),
    ...skipped.map((s) => [s.order_number, s.audience, s.company, "", "skipped", "", "", s.reason]),
  ];
  const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return `${rows.map((r) => r.map(cell).join(",")).join("\n")}\n`;
}

// Paths and content travel base64-encoded, so nothing from the sheet or the
// input is ever interpreted by /bin/sh.
function readFileCommand(path: string): string {
  const arg = Buffer.from(path, "utf8").toString("base64");
  return `node -e 'process.stdout.write(require("node:fs").readFileSync(Buffer.from(process.argv.at(-1),"base64").toString("utf8"),"utf8"))' ${arg}`;
}

function writeFileCommand(path: string, content: string): string {
  const p = Buffer.from(path, "utf8").toString("base64");
  const c = Buffer.from(content, "utf8").toString("base64");
  return `node -e 'const [p,c]=process.argv.slice(-2).map(x=>Buffer.from(x,"base64").toString("utf8"));require("node:fs").writeFileSync(p,c);console.log("wrote "+p)' ${p} ${c}`;
}

function parseCsv(text: string): Order[] {
  const records: string[][] = [];
  let field = "";
  let record: string[] = [];
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { record.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      record.push(field); field = "";
      if (record.some((v) => v !== "")) records.push(record);
      record = [];
    } else field += ch;
  }
  record.push(field);
  if (record.some((v) => v !== "")) records.push(record);
  const [header = [], ...body] = records;
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h.trim(), (r[i] ?? "").trim()])) as unknown as Order);
}
