import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Ported from AgentWorkforce/relay's scripts/changelog.mjs. See changelog.d/README.md.
const records = 'changelog.d';
const sections = ['Breaking Changes', 'Added', 'Changed', 'Deprecated', 'Removed', 'Fixed', 'Security'];
const severities = ['', 'Patch', 'Minor', 'Major'];
const shaPattern = /^[a-f0-9]{40}$/;
const versionPattern = /^\d+\.\d+\.\d+(?:\+[\da-z-]+(?:\.[\da-z-]+)*)?$/i;
const timestampPattern = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/;
const prPattern = /^pr-\d{4}-\d\d-\d\d-\d+\.json$/;

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
const read = (name) => readFileSync(join(records, name), 'utf8');
const day = (timestamp) => timestamp.slice(0, 10);
const descending = (a, b) => (a < b ? 1 : a > b ? -1 : 0);
const prName = (entry) => `pr-${day(entry.mergedAt)}-${entry.number}.json`;
const releaseName = (version) => `release-${version}.json`;

const github = (...args) =>
  execFileSync('gh', ['api', ...args], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });

function checkPr(entry, name) {
  if (
    !entry ||
    !Number.isSafeInteger(entry.number) ||
    entry.number <= 0 ||
    typeof entry.title !== 'string' ||
    !entry.title.trim() ||
    typeof entry.author !== 'string' ||
    !/^[\w-]+(?:\[bot\])?$/.test(entry.author) ||
    !timestampPattern.test(entry.mergedAt) ||
    !shaPattern.test(entry.mergeCommit) ||
    !sections.includes(entry.section) ||
    !severities.slice(1).includes(entry.severity) ||
    typeof entry.visible !== 'boolean' ||
    (name !== undefined && name !== prName(entry))
  ) {
    throw new Error(`Invalid PR changelog record ${name ?? `#${entry?.number ?? '?'}`}`);
  }
}

function checkRelease(release, name) {
  if (
    !versionPattern.test(release.version) ||
    !timestampPattern.test(release.startedAt) ||
    !shaPattern.test(release.source) ||
    !Array.isArray(release.pullRequests) ||
    name !== releaseName(release.version)
  ) {
    throw new Error(`Invalid changelog release record ${name}`);
  }
  for (const entry of release.pullRequests) checkPr(entry);
}

function loadRecords() {
  const entries = new Map();
  const releases = [];
  for (const name of readdirSync(records).filter((name) => name.endsWith('.json'))) {
    const data = JSON.parse(read(name));
    if (prPattern.test(name)) {
      checkPr(data, name);
      if (entries.has(data.number)) throw new Error(`Duplicate record for PR #${data.number}`);
      entries.set(data.number, data);
    } else {
      checkRelease(data, name);
      releases.push(data);
    }
  }
  releases.sort((a, b) => descending(a.startedAt, b.startedAt) || descending(a.version, b.version));
  return { entries, releases };
}

function writeRecord(name, value) {
  writeFileSync(join(records, name), JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
}

function presentation(title, labels) {
  const [, type = '', breaking] = /^([\w-]+)(?:\([^)]+\))?(!)?:/i.exec(title) ?? [];
  const kind = type.toLowerCase();
  const major = Boolean(breaking || labels.has('changelog:major'));
  const minor = kind === 'feat' || labels.has('changelog:minor');
  const sectionByType = new Map([
    ['feat', 'Added'],
    ['fix', 'Fixed'],
    ['security', 'Security'],
    ['deprecate', 'Deprecated'],
    ['deprecated', 'Deprecated'],
    ['remove', 'Removed'],
    ['removed', 'Removed'],
  ]);
  const section = major ? 'Breaking Changes' : (sectionByType.get(kind) ?? 'Changed');
  const visible = !labels.has('changelog:skip') && !/^chore\((?:pre)?release\):/i.test(title);
  return { section, severity: major ? 'Major' : minor ? 'Minor' : 'Patch', visible };
}

function recordPull(pull, entries) {
  const existing = entries.get(pull.number);
  if (existing) {
    if (existing.mergeCommit !== pull.merge_commit_sha) {
      throw new Error(`PR #${pull.number} has two merge commits`);
    }
    return;
  }
  const entry = {
    number: pull.number,
    title: pull.title,
    author: pull.user?.login ?? 'ghost',
    mergedAt: pull.merged_at,
    mergeCommit: pull.merge_commit_sha,
    ...presentation(pull.title, new Set(pull.labels.map(({ name }) => name))),
  };
  const name = prName(entry);
  checkPr(entry, name);
  writeRecord(name, entry);
  entries.set(entry.number, entry);
}

/** Record every PR merged on source's first-parent line since the last release. */
function collect(source, { entries, releases }) {
  const start = releases[0]?.source ?? read('cutover').trim();
  if (!shaPattern.test(start) || !shaPattern.test(source)) {
    throw new Error('Invalid changelog source commit');
  }
  git('merge-base', '--is-ancestor', start, source);
  const commits = new Set(
    git('rev-list', '--first-parent', `${start}..${source}`).trim().split(/\s+/).filter(Boolean)
  );
  const known = new Set([...entries.values()].map(({ mergeCommit }) => mergeCommit));
  for (const sha of commits) {
    if (known.has(sha)) continue;
    const pulls = JSON.parse(
      github(
        '--paginate',
        '--slurp',
        `repos/${process.env.GITHUB_REPOSITORY}/commits/${sha}/pulls?per_page=100`
      )
    ).flat();
    // The base branch does not matter: stacked PR #717 merged into its parent's
    // branch, yet its merge commit is on main's own line.
    for (const pull of pulls) {
      if (pull.merged_at && pull.merge_commit_sha === sha) recordPull(pull, entries);
    }
  }
  return [...entries.values()]
    .filter(({ mergeCommit }) => commits.has(mergeCommit))
    .sort((a, b) => a.number - b.number);
}

function formatEntry({ title, number, author, mergedAt }) {
  const literal = (value) =>
    value
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/[&<>"'\\`*_\[\]~|]/g, (char) => `&#${char.charCodeAt(0)};`);
  return `- ${literal(title)} (#${number}, ${literal(author)}, ${day(mergedAt)})`;
}

function formatRelease(heading, entries) {
  const visible = entries
    .filter((entry) => entry.visible)
    .sort((a, b) => descending(a.mergedAt, b.mergedAt) || b.number - a.number);
  const blocks = sections.flatMap((section) => {
    const lines = visible.filter((entry) => entry.section === section).map(formatEntry);
    return lines.length ? [`### ${section}\n\n${lines.join('\n')}\n\n`] : [];
  });
  return `## ${heading}\n\n${blocks.join('')}`;
}

function renderChangelog() {
  const { entries, releases } = loadRecords();
  const legacy = read('legacy.md');
  const historyAt = legacy.indexOf('\n## [') + 1;
  if (historyAt === 0) throw new Error('Missing release sections in the legacy changelog');
  const assigned = new Set();
  const published = releases.map((release) => {
    for (const { number, mergeCommit } of release.pullRequests) {
      if (entries.get(number)?.mergeCommit !== mergeCommit || assigned.has(number)) {
        throw new Error(
          `Release ${release.version} references an unknown merge or already released PR #${number}`
        );
      }
      assigned.add(number);
    }
    return formatRelease(`[${release.version}] - ${day(release.startedAt)}`, release.pullRequests);
  });
  const unreleased = [...entries.values()].filter(({ number, visible }) => visible && !assigned.has(number));
  const severity = severities[Math.max(0, ...unreleased.map((entry) => severities.indexOf(entry.severity)))];
  return (
    legacy.slice(0, historyAt) +
    formatRelease(severity ? `[Unreleased - ${severity}]` : '[Unreleased]', unreleased) +
    published.join('') +
    legacy.slice(historyAt)
  );
}

function main([command, ...args]) {
  if (command === 'render') {
    writeFileSync('CHANGELOG.md', renderChangelog());
  } else if (command === 'check') {
    if (readFileSync('CHANGELOG.md', 'utf8') !== renderChangelog()) {
      throw new Error('CHANGELOG.md differs from the generated output. See changelog.d/README.md.');
    }
  } else if (command === 'collect') {
    collect(args[0], loadRecords());
  } else if (command === 'release') {
    const [version, source] = args;
    const startedAt = github(
      '--jq',
      '.created_at',
      `repos/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
    ).trim();
    const name = releaseName(version);
    const release = { version, startedAt, source, pullRequests: [] };
    checkRelease(release, name);
    release.pullRequests = collect(source, loadRecords());
    writeRecord(name, release);
  } else {
    throw new Error(`Unknown changelog command: ${command}`);
  }
}

main(process.argv.slice(2));
