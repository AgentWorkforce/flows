import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { redactText } from './publish-evidence.mjs';

export function assertPublishedCastMatches(rawText, publishedText) {
  const parse = text => text.trimEnd().split('\n').map(JSON.parse);
  const [rawHeader, ...raw] = parse(rawText);
  const [publishedHeader, ...published] = parse(publishedText);
  for (const [key, value] of Object.entries(rawHeader)) {
    assert.deepEqual(publishedHeader[key], key === 'command' && typeof value === 'string' ? redactText(value) : value,
      `Published cast header changed: ${key}`);
  }
  assert.deepEqual(published, raw.map(event => [event[0], event[1], redactText(event[2])]),
    'Published event times, types or redacted payloads differ from the raw capture');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [rawRoot, publishedRoot] = process.argv.slice(2);
  assert.ok(rawRoot && publishedRoot, 'Usage: node audit-captures.mjs RAW_ROOT PUBLISHED_EVIDENCE_ROOT');
  for (const useCase of ['uc1', 'uc2']) {
    assertPublishedCastMatches(readFileSync(join(rawRoot, useCase, 'terminal.cast'), 'utf8'),
      readFileSync(join(publishedRoot, useCase, 'terminal.cast'), 'utf8'));
    const html = readFileSync(join(rawRoot, useCase, 'playback.html'), 'utf8');
    new vm.Script(html.match(/<script>([\s\S]*?)<\/script>/)[1]);
    console.log(`PASS ${useCase}: header, event times/types and redacted payloads match raw capture; player JavaScript parses (browser rendering not exercised)`);
  }
}
