import { resolve } from 'node:path';
import { entriesFromDirectory } from './fake-github.js';

const path = 'extensions/babysitter';

/**
 * The GitHub tree of an earlier native Babysitter commit: today's package with
 * the files that have changed since then restored. The bundle digest covers
 * every file, README included, so a change here to a file without a stored copy
 * makes the pinned digest assertions fail.
 */
export function releasedEntries(version: '0.2.0' | '0.2.1') {
  const released = new Map(entriesFromDirectory(resolve(`../../testdata/plugins/babysitter-v${version}`), path)
    .map(entry => [entry.path, entry]));
  return entriesFromDirectory(resolve('../..', path), path).map(entry => released.get(entry.path) ?? entry);
}
