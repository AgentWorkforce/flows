// zendesk-reschedule-outreach — notify brands and retailers about rescheduled
// deliveries through Zendesk, after a supervisor approves the batch.
//
// Ops moves the delivery dates and hands CX a sheet. This flow reads that sheet,
// groups orders so each brand or retailer contact gets one message per company,
// listing all of that company's orders, fills the brand or retailer template,
// and asks the approver once with the recipients, a sample of each template,
// and every order it cannot notify. Only after a "yes" does it create one
// Zendesk ticket per contact per company, addressed to that contact by email, with the message as a public first
// comment. Zendesk emails it, and replies come back into the same ticket.
//
// No LLM is involved: the messages are templates over the sheet, so what the
// approver sees is exactly what is sent. Each ticket write is a journaled
// effect, so a resumed run never sends the same message twice.
//
//   flows run examples/zendesk-reschedule-outreach/zendesk-reschedule-outreach.flow.ts \
//     --input '{"csvPath":"orders.csv","approver":"cx-lead"}'
//   flows answer <run> <wait> yes       # <wait> is the approval id `flows run` prints
//   flows resume <run>
//
// Needs a relayfile mount with Zendesk connected (RELAYFILE_MOUNT_PATH), or
// RELAYFLOWS_ZENDESK_MOCK=1 to rehearse without sending. See README.md.

import { flow, type Ctx } from "@relayflows/surface";
import { createHash } from "node:crypto";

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
  /** Set false to create internal notes instead of public replies. */
  publicComment?: boolean;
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
  fingerprint: string;
  legacyFingerprints: string[];
  legacySafe: boolean;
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
// Relative, no `..` segment, ends in .csv.
const RESULTS_PATH = /^(?!\/)(?!.*(?:^|\/)\.\.(?:\/|$))[A-Za-z0-9_./-]{1,200}\.csv$/;
const MAX_MESSAGES = 500;
// f.run keeps only the last 64 KiB of stdout, and Linux caps one argv string at
// 128 KiB. Files move in 32 KiB chunks (about 44 KiB once base64-encoded), so
// neither limit is reached however large the sheet or the results file is.
const CHUNK_BYTES = 32 * 1024;
const MAX_SHEET_BYTES = 8 * 1024 * 1024;
const MAX_RESULTS_BYTES = 64 * 1024 * 1024;

export default flow<OutreachInput>(
  "zendesk-reschedule-outreach",
  async (f, input) => {
    const resultsPath = input.resultsPath ?? "zendesk-outreach-results.csv";
    if (!input.approver || (input.tag !== undefined && !TAG.test(input.tag)) || !RESULTS_PATH.test(resultsPath)) {
      await f.run("echo 'Stopped: approver is required; tag must be lowercase [a-z0-9_-]; resultsPath must be a relative .csv path without ..' >&2");
      return f.done("needs_human");
    }
    if (input.csvPath && (await f.run(samePathCommand(input.csvPath, resultsPath))).trim() !== "different") {
      await f.run("echo 'Stopped: resultsPath is the order sheet itself; choose another resultsPath.' >&2");
      return f.done("needs_human");
    }

    let orders = input.orders ?? [];
    if (!input.orders && input.csvPath) {
      const sheet = await readSheet(f, input.csvPath, MAX_SHEET_BYTES);
      if (sheet === null) {
        await f.run(`echo 'Stopped: the order sheet is larger than ${MAX_SHEET_BYTES} bytes or changed while it was read.' >&2`);
        return f.done("needs_human");
      }
      orders = parseCsv(sheet);
    }
    if (orders.length === 0) {
      await f.run("echo 'Stopped: no orders. Pass csvPath or orders.' >&2");
      return f.done("needs_human");
    }

    const templates = { ...DEFAULT_TEMPLATES, ...input.templates };
    const { messages, skipped } = plan(orders, templates, input.publicComment !== false);
    const { receipts: previous, rows: previousRows, needsReconciliation } = await readPreviousResults(f, resultsPath);
    if (needsReconciliation) {
      await f.run("echo 'Stopped: existing sent results lack fingerprints; reconcile their Zendesk tickets before reusing this resultsPath.' >&2");
      return f.done("needs_human");
    }
    const migratedLegacy = reconcileLegacyReceipts(messages, previous, previousRows);
    const pending = messages.filter((message) => !previous.has(message.fingerprint));
    if (messages.length > MAX_MESSAGES) {
      await f.run(`echo 'Stopped: ${messages.length} messages exceeds the ${MAX_MESSAGES} per-run limit; split the sheet.' >&2`);
      return f.done("needs_human");
    }
    // Reserve enough space for every still-pending confirmation before the
    // first send. Otherwise a checkpoint could outgrow the next run's reader.
    const projected = resultsCsv(skipped, pending.map((message) => ({
      message, ticket: "9".repeat(128), url: "u".repeat(512),
    })), messages, previous, previousRows, migratedLegacy);
    if (Buffer.byteLength(projected, "utf8") > MAX_RESULTS_BYTES) {
      await f.run("echo 'Stopped: projected results exceed the 64 MiB receipt limit; split the batch.' >&2");
      return f.done("needs_human");
    }
    if (pending.length === 0) {
      await writeResults(f, resultsPath, resultsCsv(skipped, [], messages, previous, previousRows, migratedLegacy));
      return f.done(messages.length ? "success" : "needs_human");
    }

    const approved = await f.human(preview(orders.length, pending, skipped, input.publicComment !== false), { to: input.approver });
    if (!approved) return f.done("declined");

    const tags = ["delivery-reschedule", ...(input.tag ? [input.tag] : [])];
    const sent: { message: Message; ticket: string; url: string }[] = [];
    for (const message of pending) {
      // A pending receipt parks the journaled effect. Let it propagate so a
      // resume replays this exact step before writing a checkpoint.
      const result = await f.zendesk.tickets.write({}, {
        subject: message.subject,
        requester: { email: message.email, name: message.name },
        comment: { body: message.body, public: input.publicComment !== false },
        tags: [...tags, `reschedule-${message.audience}`],
      });
      const receipt = result.receipt ?? {};
      const ticket = receipt.created ?? receipt.id ?? receipt.externalId;
      if (!ticket) throw new Error("Zendesk did not return a ticket id");
      sent.push({ message, ticket: String(ticket), url: String(receipt.url ?? "") });
      // Checkpoint after each recipient, so a fresh run can reuse confirmed
      // ticket ids even when another recipient fails later in the batch.
      await writeResults(f, resultsPath, resultsCsv(skipped, sent, messages, previous, previousRows, migratedLegacy));
    }

    f.done("success");
  },
);

function plan(orders: Order[], templates: Record<Audience, Template>, publicComment: boolean) {
  const groups = new Map<string, Omit<Message, "subject" | "body" | "fingerprint" | "legacyFingerprints" | "legacySafe">>();
  const skipped: Skipped[] = [];
  for (const order of orders) {
    const missing = (["order_number", "brand", "retailer", "original_delivery_date", "new_delivery_date"] as const)
      .filter((field) => !order[field]?.trim());
    for (const audience of ["brand", "retailer"] as const) {
      const company = order[audience]?.trim() ?? "";
      if (missing.length) {
        skipped.push({ order_number: order.order_number ?? "", audience, company, reason: `missing required field(s): ${missing.join(", ")}` });
        continue;
      }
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
      // One message per contact per company, so every message names the
      // company its orders belong to.
      const key = `${audience}:${email}:${company.toLowerCase()}`;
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
    const subject = fill(template.subject);
    const body = fill(template.body);
    // Include source order identity even when a custom template omits the
    // {{orders}} placeholder and renders identical text for different rows.
    const orderIdentity = group.orders.map((o) => [o.order_number, o.brand, o.retailer, o.original_delivery_date, o.new_delivery_date])
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    const fingerprint = createHash("sha256").update(JSON.stringify([group.audience, group.company, group.email, subject, body, publicComment, orderIdentity])).digest("hex");
    const legacyFingerprints = [
      [group.audience, group.company, group.email, subject, body, publicComment],
      // This older format predates the internal-note option and always meant
      // a public comment. Never use it as proof of an internal note.
      ...(publicComment ? [[group.audience, group.company, group.email, subject, body]] : []),
    ].map((parts) => createHash("sha256").update(JSON.stringify(parts)).digest("hex"));
    const legacySafe = template.subject.includes("{{orders}}") || template.body.includes("{{orders}}");
    return { ...group, subject, body, fingerprint, legacyFingerprints, legacySafe };
  });
  return { messages, skipped };
}

function preview(orderCount: number, messages: Message[], skipped: Skipped[], publicComment: boolean): string {
  const covered = new Set(messages.flatMap((m) => m.orders.map((o) => o.order_number))).size;
  const sample = (audience: Audience) => {
    const m = messages.find((x) => x.audience === audience);
    return m ? [`--- Sample ${audience} message ---`, `To: ${m.name} <${m.email}>`, `Subject: ${m.subject}`, "", m.body, ""] : [];
  };
  return [
    `Send ${messages.length} Zendesk ${publicComment ? "public replies" : "internal notes"} covering ${covered} of ${orderCount} orders?`,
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

function resultsCsv(
  skipped: Skipped[],
  sent: { message: Message; ticket: string; url: string }[],
  messages: Message[],
  previous: Map<string, { ticket: string; url: string }>,
  previousRows: string[][],
  migratedLegacy: Set<string>,
): string {
  const current = new Set(messages.map((message) => message.fingerprint));
  const mock = process.env.RELAYFLOWS_ZENDESK_MOCK === "1";
  const rows = [
    ["order_number", "audience", "company", "recipient", "status", "ticket", "url", "reason", "fingerprint"],
    ...messages.flatMap((message) => {
      const confirmed = sent.find((item) => item.message === message) ?? previous.get(message.fingerprint);
      if (!confirmed) return [];
      return message.orders.map((o) => [o.order_number, message.audience, message.company, message.email,
        "sent", confirmed.ticket, confirmed.url, "", message.fingerprint]);
    }),
    ...skipped.map((s) => [s.order_number, s.audience, s.company, "", "failed", "", "", s.reason, ""]),
    // Keep confirmations from older batches so switching sheets and then
    // returning to the first sheet cannot send those recipients again.
    ...previousRows.filter((row) => !migratedLegacy.has(JSON.stringify([row[8], row[5]]))
      && (!current.has(row[8] ?? "") || row[5]?.startsWith("mock-") !== mock)),
  ];
  const cell = (v: string) => {
    const safe = spreadsheetSafe(v);
    return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return `${rows.map((r) => r.map(cell).join(",")).join("\n")}\n`;
}

function spreadsheetSafe(value: string): string {
  // A leading = + - @ (or tab/CR) would run as a spreadsheet formula.
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function reconcileLegacyReceipts(
  messages: Message[],
  previous: Map<string, { ticket: string; url: string }>,
  previousRows: string[][],
): Set<string> {
  const migrated = new Set<string>();
  for (const message of messages) {
    if (previous.has(message.fingerprint)) continue;
    for (const legacy of message.legacyFingerprints) {
      const receipt = previous.get(legacy);
      if (!receipt) continue;
      const rows = previousRows.filter((row) => row[8] === legacy && row[1] === message.audience && row[2] === spreadsheetSafe(message.company)
        && row[3] === spreadsheetSafe(message.email) && row[5] === spreadsheetSafe(receipt.ticket));
      if (!message.legacySafe && rows.length) {
        throw new Error("Existing results use an ambiguous legacy fingerprint: template omitted {{orders}}. Reconcile the saved tickets before running again.");
      }
      const oldOrders = rows.map((row) => row[0]).sort();
      const newOrders = message.orders.map((order) => spreadsheetSafe(order.order_number)).sort();
      // Older versions trimmed receipt cells while reading. Accept that
      // representation only for a legacy fingerprint whose template includes
      // {{orders}}; its rendered text still distinguishes padded identifiers.
      const oldShape = JSON.stringify(oldOrders);
      if (oldShape !== JSON.stringify(newOrders)
        && oldShape !== JSON.stringify(newOrders.map((order) => order.trim()).sort())) continue;
      previous.set(message.fingerprint, receipt);
      migrated.add(JSON.stringify([legacy, receipt.ticket]));
      break;
    }
  }
  return migrated;
}

async function readPreviousResults(f: Ctx, path: string): Promise<{
  receipts: Map<string, { ticket: string; url: string }>;
  rows: string[][];
  needsReconciliation: boolean;
}> {
  const exists = (await f.run(`node -e 'const fs=require("node:fs");process.stdout.write(fs.existsSync(Buffer.from(process.argv.at(-1),"base64").toString("utf8"))?"yes":"no")' ${b64(path)}`)).trim();
  if (exists !== "yes") return { receipts: new Map(), rows: [], needsReconciliation: false };
  const content = await readSheet(f, path, MAX_RESULTS_BYTES);
  if (content === null) throw new Error("Existing results CSV is too large or changed while reading; retry when it is stable");
  const prior = parseCsv(content, true) as unknown as Record<string, string>[];
  const receipts = new Map<string, { ticket: string; url: string }>();
  const rows: string[][] = [];
  let needsReconciliation = false;
  const mock = process.env.RELAYFLOWS_ZENDESK_MOCK === "1";
  for (const row of prior) {
    if (row.status === "sent" && row.ticket && !row.fingerprint) needsReconciliation = true;
    if (row.status === "sent" && row.fingerprint && row.ticket) {
      if (row.ticket.startsWith("mock-") === mock) {
        receipts.set(row.fingerprint, { ticket: row.ticket, url: row.url ?? "" });
      }
      rows.push([row.order_number ?? "", row.audience ?? "", row.company ?? "", row.recipient ?? "", "sent", row.ticket, row.url ?? "", "", row.fingerprint]);
    }
  }
  return { receipts, rows, needsReconciliation };
}

// Paths and content travel base64-encoded, so nothing from the sheet or the
// input is ever interpreted by /bin/sh.
const b64 = (text: string) => Buffer.from(text, "utf8").toString("base64");

/**
 * Read the sheet in chunks; `null` when it is too large or changed mid-read.
 *
 * Every chunk reports the file's version (inode, size, mtime and ctime in
 * nanoseconds). Chunks are accepted only while the version holds, and a final
 * step re-checks it, so an edit or a same-size replacement between chunks, or
 * between a crash and a resumed read, stops the run instead of mixing versions.
 */
export async function readSheet(f: Ctx, path: string, maxBytes = MAX_SHEET_BYTES): Promise<string | null> {
  const parts: Buffer[] = [];
  let received = 0;
  let size = -1;
  let version = "";
  do {
    const chunk = JSON.parse((await f.run(readChunkCommand(path, received))).trim()) as {
      size: number;
      version: string;
      data: string;
    };
    if (size === -1) ({ size, version } = chunk);
    if (chunk.version !== version || chunk.size !== size || size > maxBytes) return null;
    const bytes = Buffer.from(chunk.data, "base64");
    if (bytes.length === 0 && received < size) return null;
    parts.push(bytes);
    received += bytes.length;
  } while (received < size);
  if (received !== size) return null;
  if ((await f.run(sheetVersionCommand(path))).trim() !== version) return null;
  return Buffer.concat(parts).toString("utf8");
}

const STAT_VERSION =
  'const st=fs.fstatSync(fd,{bigint:true});const version=[st.dev,st.ino,st.size,st.mtimeNs,st.ctimeNs].join(":");';

export function readChunkCommand(path: string, offset: number): string {
  return `node -e 'const fs=require("node:fs");const [p,o,n]=process.argv.slice(-3);const fd=fs.openSync(Buffer.from(p,"base64").toString("utf8"),"r");${STAT_VERSION}const size=Number(st.size);const b=Buffer.alloc(Math.max(0,Math.min(+n,size-+o)));let r=0;while(r<b.length){const k=fs.readSync(fd,b,r,b.length-r,+o+r);if(k<=0)throw new Error("short read");r+=k}process.stdout.write(JSON.stringify({size,version,data:b.toString("base64")}))' ${b64(path)} ${offset} ${CHUNK_BYTES}`;
}

export function sheetVersionCommand(path: string): string {
  return `node -e 'const fs=require("node:fs");const fd=fs.openSync(Buffer.from(process.argv.at(-1),"base64").toString("utf8"),"r");${STAT_VERSION}process.stdout.write(version)' ${b64(path)}`;
}

export function samePathCommand(a: string, b: string): string {
  return `node -e 'const fs=require("node:fs"),path=require("node:path");const r=(x)=>{const p=path.resolve(Buffer.from(x,"base64").toString("utf8"));try{return fs.realpathSync(p)}catch{return p}};const [a,b]=process.argv.slice(-2).map(r);process.stdout.write(a===b?"same":"different")' ${b64(a)} ${b64(b)}`;
}

/**
 * Write the results to a run-private temporary file, then rename it into
 * place, so a failed write never leaves a truncated file at `path`.
 *
 * - The temporary name is created exclusively by a journaled step, so a
 *   resumed run reuses its own file and concurrent runs never share one.
 * - Each chunk is written at its fixed byte offset, looping until every byte
 *   lands (a short write never leaves a gap), so re-running a chunk step after
 *   a crash rewrites the same bytes instead of appending them again.
 * - The final step truncates to the exact length and checks it before the
 *   rename.
 */
export async function writeResults(f: Ctx, path: string, content: string): Promise<void> {
  const bytes = Buffer.from(content, "utf8");
  const temp = (await f.run(createTempCommand(path))).trim();
  for (let offset = 0; offset < bytes.length; offset += CHUNK_BYTES) {
    await f.run(writeChunkCommand(temp, offset, bytes.subarray(offset, offset + CHUNK_BYTES)));
  }
  await f.run(finishResultsCommand(temp, path, bytes.length));
}

export function createTempCommand(path: string): string {
  return `node -e 'const fs=require("node:fs"),path=require("node:path"),{randomUUID}=require("node:crypto");const p=Buffer.from(process.argv.at(-1),"base64").toString("utf8");fs.mkdirSync(path.dirname(p),{recursive:true});const t=p+"."+randomUUID()+".partial";fs.closeSync(fs.openSync(t,"wx"));process.stdout.write(t)' ${b64(path)}`;
}

export function writeChunkCommand(temp: string, offset: number, chunk: Uint8Array): string {
  return `node -e 'const fs=require("node:fs");const [p,o,c]=process.argv.slice(-3);const b=Buffer.from(c,"base64");const fd=fs.openSync(Buffer.from(p,"base64").toString("utf8"),"r+");let w=0;try{while(w<b.length){const k=fs.writeSync(fd,b,w,b.length-w,+o+w);if(k<=0)throw new Error("short write");w+=k}}finally{fs.closeSync(fd)}' ${b64(temp)} ${offset} ${Buffer.from(chunk).toString("base64")}`;
}

export function finishResultsCommand(temp: string, path: string, length: number): string {
  return `node -e 'const fs=require("node:fs");const [t,q,n]=process.argv.slice(-3);const tp=Buffer.from(t,"base64").toString("utf8"),qp=Buffer.from(q,"base64").toString("utf8");if(fs.existsSync(tp)){fs.truncateSync(tp,+n);if(fs.statSync(tp).size!==+n)throw new Error("results size mismatch");fs.renameSync(tp,qp)}else if(!fs.existsSync(qp)||fs.statSync(qp).size!==+n){throw new Error("results temp file missing")}console.log("wrote "+qp)' ${b64(temp)} ${b64(path)} ${length}`;
}

function parseCsv(text: string, preserveCells = false): Order[] {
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
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h.trim(), preserveCells ? (r[i] ?? "") : (r[i] ?? "").trim()])) as unknown as Order);
}
