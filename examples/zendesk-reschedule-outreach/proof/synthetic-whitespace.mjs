import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import flow from '../zendesk-reschedule-outreach.flow.ts';
import { getFlowDefinition } from '@relayflows/surface/runtime';

process.env.RELAYFLOWS_ZENDESK_MOCK = '1';
const root = mkdtempSync(join(tmpdir(), 'zendesk-whitespace-'));
process.chdir(root);
const order = (number) => ({
  order_number: number,
  brand: 'Synthetic Brand',
  retailer: 'Synthetic Retailer',
  original_delivery_date: '2026-12-17',
  new_delivery_date: '2026-12-19',
  brand_contact_name: 'Brand Tester',
  brand_contact_email: 'brand@example.test',
  retailer_contact_name: 'Retailer Tester',
  retailer_contact_email: 'retailer@example.test',
});
let nextTicket = 1;
const execute = async (orders, resultsPath) => {
  const writes = [];
  let approvals = 0;
  let verdict = '';
  const f = {
    run: async (command) => execSync(command, { encoding: 'utf8', maxBuffer: 100000 }),
    human: async () => { approvals++; return true; },
    zendesk: { tickets: { write: async (_, ticket) => {
      writes.push(ticket);
      const id = `mock-${nextTicket++}`;
      return { path: `/zendesk/tickets/${id}.json`, receipt: { created: id, url: `https://example.test/${id}` } };
    } } },
    done: (value) => { verdict = value; },
  };
  const source = Array.isArray(orders) ? { orders } : { csvPath: orders };
  await getFlowDefinition(flow).body(f, { ...source, approver: 'synthetic-approver', resultsPath });
  return { writes, approvals, verdict };
};

const padded = order(' A1 ');
const other = order('B1');
const first = await execute([padded], 'current.csv');
assert.equal(first.writes.length, 2);
const second = await execute([other], 'current.csv');
assert.equal(second.writes.length, 2);
assert.ok(readFileSync('current.csv', 'utf8').includes('\n A1 ,brand,'));
const third = await execute([padded], 'current.csv');
assert.deepEqual([third.approvals, third.writes.length, third.verdict], [0, 0, 'success']);
assert.ok(readFileSync('current.csv', 'utf8').includes('\n A1 ,brand,'));
console.log('current_padding_preserved true cross_batch_duplicate_writes 0');

writeFileSync('orders.csv', [
  'order_number,brand,retailer,original_delivery_date,new_delivery_date,brand_contact_name,brand_contact_email,retailer_contact_name,retailer_contact_email',
  ' A1 , Synthetic Brand , Synthetic Retailer ,2026-12-17,2026-12-19,Brand Tester,brand@example.test,Retailer Tester,retailer@example.test',
].join('\n') + '\n');
const sheet = await execute('orders.csv', 'sheet.csv');
assert.equal(sheet.writes.length, 2);
assert.ok(readFileSync('sheet.csv', 'utf8').includes('\nA1,brand,'));
assert.ok(!readFileSync('sheet.csv', 'utf8').includes('\n A1 ,brand,'));
console.log('sheet_input_trimmed true');

const initialLegacy = await execute([padded], 'legacy.csv');
assert.equal(initialLegacy.writes.length, 2);
const legacyHashes = Object.fromEntries(initialLegacy.writes.map((ticket) => {
  const audience = ticket.tags.includes('reschedule-brand') ? 'brand' : 'retailer';
  const company = audience === 'brand' ? padded.brand : padded.retailer;
  const hash = createHash('sha256').update(JSON.stringify([
    audience, company, ticket.requester.email, ticket.subject, ticket.comment.body, true,
  ])).digest('hex');
  return [audience, hash];
}));
const oldRows = readFileSync('legacy.csv', 'utf8').trimEnd().split('\n');
const migratedFile = oldRows.map((line, i) => {
  if (i === 0) return line;
  const cells = line.split(',');
  cells[0] = cells[0].trim(); // prior parser had already lost padding
  cells[8] = legacyHashes[cells[1]];
  return cells.join(',');
}).join('\n') + '\n';
writeFileSync('legacy.csv', migratedFile);
const replay = await execute([padded], 'legacy.csv');
assert.deepEqual([replay.approvals, replay.writes.length, replay.verdict], [0, 0, 'success']);
assert.ok(readFileSync('legacy.csv', 'utf8').includes('\n A1 ,brand,'));
const legacyOther = await execute([other], 'legacy.csv');
assert.equal(legacyOther.writes.length, 2);
const legacyReturn = await execute([padded], 'legacy.csv');
assert.deepEqual([legacyReturn.approvals, legacyReturn.writes.length, legacyReturn.verdict], [0, 0, 'success']);
console.log('legacy_padded_reused true legacy_cross_batch_duplicate_writes 0');

const distinct = await execute([order('A1')], 'legacy.csv');
assert.deepEqual([distinct.approvals, distinct.writes.length, distinct.verdict], [1, 2, 'success']);
console.log('distinct_unpadded_order_new_writes 2');
