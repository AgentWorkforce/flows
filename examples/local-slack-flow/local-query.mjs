import { readFile } from 'node:fs/promises';
// Synthetic fixture stays on local disk, outside the Relayfile mount.
const rows = JSON.parse(await readFile(new URL('./synthetic-data.json', import.meta.url), 'utf8'));
console.log(JSON.stringify({ rows: rows.length, total: rows.reduce((n, row) => n + row.amount, 0) }));
