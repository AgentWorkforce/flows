// Publish only selected captures. Raw local journals and environments stay outside Git.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export function redactText(text) {
  return text
    .replace(/PATH='[^']*'/g, "PATH='<EXECUTABLE_PATH>'")
    .replace(/\/Users\/[^/]+\/Projects\/AgentWorkforce\/flows-wt/g, '<WORKTREES>')
    .replace(/\/Volumes\/[^/]+\/AgentWorkforce\/flows-wt/g, '<WORKTREES>')
    .replace(/\/Users\/[^/\s'"<>]+/g, '/Users/<user>')
    .replace(/\/Volumes\/[^/]+/g, '/Volumes/<drive>')
    .replace(/\/home\/[^/\s'"<>]+/g, '/home/<user>');
}

export function redactCapture(text, extension) {
  if (extension === 'cast') {
    const [header, ...events] = text.trimEnd().split('\n').map(JSON.parse);
    if (typeof header.command === 'string') header.command = redactText(header.command);
    header.redactions = 'Machine path aliases and executable search paths; event times preserved';
    return [header, ...events.map(event => [event[0], event[1], redactText(event[2])])]
      .map(value => JSON.stringify(value)).join('\n') + '\n';
  }
  const prefix = extension === 'txt'
    ? 'REDACTED CAPTURE: machine path aliases -> <WORKTREES>; home/volume and executable search paths masked.\n'
    : '';
  return prefix + redactText(text);
}

export function publishEvidence(raw, destination, useCase) {
  assert.ok(['UC1', 'UC2'].includes(useCase));
  mkdirSync(destination, { recursive: true });
  const files = [['terminal.cast', 'terminal.cast'], ['terminal.txt', 'terminal.txt'],
    ['take/source-status.txt', 'source-status.txt']];
  if (useCase === 'UC1') files.push(
    ['take/uc1-build-surface.txt', 'build-surface.txt'], ['take/uc1-build-sdk.txt', 'build-sdk.txt'],
    ['take/uc1-build-daemon.txt', 'build-daemon.txt'], ['take/uc1-verification.txt', 'verification.txt'],
    ['take/verification.json', 'verification.json'], ['take/verification-context.json', 'verification-context.json'],
    ['take/uc1-park.txt', 'park.txt'], ['take/uc1-answer.txt', 'answer.txt'], ['take/take.json', 'take.json']);
  else files.push(['take/uc2-build.txt', 'build.txt'], ['take/uc2-tests.txt', 'uc2-tests.txt'],
    ['take/uc2-run.txt', 'uc2-run.txt'], ['take/uc2-replay.json', 'uc2-replay.json']);
  for (const [input, output] of files) {
    const text = readFileSync(join(raw, input), 'utf8');
    writeFileSync(join(destination, output), redactCapture(text, output.split('.').at(-1)));
  }
  writeFileSync(join(destination, 'capture-context.json'), JSON.stringify({
    mode: 'synthetic fixture', useCase,
    redactions: 'Machine paths and executable search paths only. Cast event times are unchanged.',
    aliases: 'Logical home checkout paths and physical volume paths map to the same <WORKTREES> root.',
    rawCaptures: 'Retained locally outside Git; journals are never copied by this publisher.',
  }, null, 2) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [raw, destination, useCase] = process.argv.slice(2);
  assert.ok(raw && destination && useCase, 'Usage: node publish-evidence.mjs RAW_CASE_DIR DESTINATION UC1|UC2');
  publishEvidence(raw, destination, useCase);
  console.log(`Published selected, redacted ${useCase} captures`);
}
