import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./changelog.mjs', import.meta.url));
const pushRelease = fileURLToPath(new URL('./push-release.sh', import.meta.url));
const header = '# Changelog\n\n';
const history = '## [1.0.0] - 2026-01-01\n\n### Fixed\n\n- Legacy note\n';

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'flows-changelog-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const put = (path, data) => writeFileSync(join(cwd, path), data);
  const read = (path) => readFileSync(join(cwd, path), 'utf8');
  mkdirSync(join(cwd, 'changelog.d'));
  put('changelog.d/legacy.md', header + history);
  return {
    cwd,
    put,
    read,
    json: (path, data) => put(path, JSON.stringify(data) + '\n'),
    command: (args, env = {}) =>
      execFileSync(process.execPath, [script, ...args], {
        cwd, env: { ...process.env, ...env }, encoding: 'utf8', stdio: 'pipe',
      }),
  };
}

function entry(number, overrides = {}) {
  return {
    number,
    title: `fix(sdk): Preserve message ${number}`,
    author: 'relay-bot[bot]',
    mergedAt: '2026-12-10T13:30:01Z',
    mergeCommit: number.toString(16).padStart(40, '0'),
    section: 'Fixed',
    severity: 'Patch',
    visible: true,
    ...overrides,
  };
}

/** A repository whose main has one commit per PR, with `gh` answering for them. */
function repository(t, pulls) {
  const base = fixture(t);
  const { cwd, put } = base;
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();
  const commit = (title) => {
    git('add', '-A');
    git('commit', '--quiet', '--allow-empty', '-m', title);
    return git('rev-parse', 'HEAD');
  };
  git('init', '--quiet', '--initial-branch=main');
  git('config', 'user.name', 'Changelog Test');
  git('config', 'user.email', 'changelog-test@example.com');
  mkdirSync(join(cwd, 'scripts'));
  put('scripts/changelog.mjs', readFileSync(script, 'utf8'));
  for (const name of ['surface', 'sdk', 'runtime-linux-x64', 'runtime-darwin-arm64', 'relayflows']) {
    mkdirSync(join(cwd, 'packages', name), { recursive: true });
    put(`packages/${name}/package.json`, '{"version":"1.0.0"}\n');
    put(`packages/${name}/package-lock.json`, '{}\n');
  }
  put('changelog.d/cutover', commit('chore(release): v1.0.0') + '\n');
  base.command(['render']);
  commit('Introduce the changelog');
  const responses = {};
  const shas = pulls.map((pull) => {
    const sha = commit(`PR #${pull.number}`);
    responses[sha] = [[{
      merge_commit_sha: sha,
      merged_at: '2026-12-10T13:30:01Z',
      user: { login: 'octocat' },
      base: { ref: 'main' },
      labels: [],
      ...pull,
    }]];
    return sha;
  });
  mkdirSync(join(cwd, '.git/bin'));
  put('.git/responses.json', JSON.stringify(responses));
  put('.git/bin/gh', `#!/usr/bin/env node
const path = process.argv.at(-1);
if (path.includes('/actions/runs/')) process.stdout.write('2026-12-11T00:00:00Z');
else {
  const sha = /commits\\/([a-f0-9]{40})\\/pulls/.exec(path)[1];
  process.stdout.write(JSON.stringify(require(${JSON.stringify(join(cwd, '.git/responses.json'))})[sha] ?? [[]]));
}
`);
  chmodSync(join(cwd, '.git/bin/gh'), 0o755);
  const env = {
    PATH: join(cwd, '.git/bin') + delimiter + process.env.PATH,
    GITHUB_REPOSITORY: 'owner/repo',
    GITHUB_RUN_ID: '123',
  };
  return { ...base, git, commit, shas, command: (args) => base.command(args, env), env };
}

test('render the same bytes from the same records in any order or time zone', (t) => {
  const first = fixture(t);
  const second = fixture(t);
  first.command(['render']);
  assert.equal(first.read('CHANGELOG.md'), `${header}## [Unreleased]\n\n${history}`);

  const rows = [
    entry(9, { title: 'fix(sdk): Show <code>[message]</code>' }),
    entry(100),
    entry(101, { title: 'feat(sdk): Add', section: 'Added', severity: 'Minor' }),
    entry(102, { visible: false, severity: 'Major' }),
  ];
  for (const row of rows) first.json(`changelog.d/pr-2026-12-10-${row.number}.json`, row);
  for (const row of rows.toReversed()) second.json(`changelog.d/pr-2026-12-10-${row.number}.json`, row);
  first.command(['render'], { TZ: 'Pacific/Kiritimati' });
  second.command(['render'], { TZ: 'America/Los_Angeles' });
  assert.equal(
    first.read('CHANGELOG.md'),
    header +
      '## [Unreleased - Minor]\n\n' +
      '### Added\n\n- feat(sdk): Add (#101, relay-bot&#91;bot&#93;, 2026-12-10)\n\n' +
      '### Fixed\n\n' +
      '- fix(sdk): Preserve message 100 (#100, relay-bot&#91;bot&#93;, 2026-12-10)\n' +
      '- fix(sdk): Show &#60;code&#62;&#91;message&#93;&#60;/code&#62; (#9, relay-bot&#91;bot&#93;, 2026-12-10)\n\n' +
      history
  );
  assert.equal(second.read('CHANGELOG.md'), first.read('CHANGELOG.md'));
  first.command(['check']);
  first.put('CHANGELOG.md', first.read('CHANGELOG.md') + 'edited by hand\n');
  assert.throws(() => first.command(['check']), /differs from the generated output/);
});

test('titles and labels choose the section, pending level and visibility', (t) => {
  const label = (name) => ({ labels: [{ name }] });
  const cases = [
    [{ title: 'Plain title' }, 'Changed', 'Patch', true],
    [{ title: 'fix(sdk): x' }, 'Fixed', 'Patch', true],
    [{ title: 'feat: x' }, 'Added', 'Minor', true],
    [{ title: 'refactor(kernel)!: x' }, 'Breaking Changes', 'Major', true],
    [{ title: 'fix: x', ...label('changelog:minor') }, 'Fixed', 'Minor', true],
    [{ title: 'fix: x', ...label('changelog:major') }, 'Breaking Changes', 'Major', true],
    [{ title: 'feat: x', ...label('changelog:skip') }, 'Added', 'Minor', false],
    [{ title: 'chore(release): v1.0.1' }, 'Changed', 'Patch', false],
    // A stacked PR: merged into its parent's branch, but on main's own line.
    [{ title: 'Stacked', base: { ref: 'parent-branch' } }, 'Changed', 'Patch', true],
  ];
  const { command, read, git } = repository(t, cases.map(([pull], index) => ({ number: index + 1, ...pull })));
  command(['collect', git('rev-parse', 'HEAD')]);
  cases.forEach(([pull, section, severity, visible], index) => {
    const record = JSON.parse(read(`changelog.d/pr-2026-12-10-${index + 1}.json`));
    assert.deepEqual(
      { section: record.section, severity: record.severity, visible: record.visible },
      { section, severity, visible },
      pull.title
    );
  });
});

test('a release takes the merges in its source and leaves newer ones pending', (t) => {
  const { command, read, shas } = repository(t, [
    { number: 42, title: 'fix: Ship this' },
    { number: 43, title: 'feat: Keep this pending' },
  ]);
  command(['release', '1.0.1', shas[0]]);
  command(['render']);
  assert.match(read('CHANGELOG.md'), /## \[Unreleased\]\n\n## \[1\.0\.1\] - 2026-12-11\n\n### Fixed\n\n.*#42/);
  command(['collect', shas[1]]);
  command(['render']);
  const [unreleased, released] = read('CHANGELOG.md').split('## [1.0.1]');
  assert.match(unreleased, /\[Unreleased - Minor\][\s\S]*#43/);
  assert.doesNotMatch(unreleased, /#42/);
  assert.match(released, /#42/);
  assert.ok(released.endsWith(history));
  // An older source than the last release must fail before npm publish.
  assert.throws(() => command(['release', '1.0.2', read('changelog.d/cutover').trim()]));
});

/** Run push-release.sh from `source` while `main` on the remote is elsewhere. */
function release(repo, source, { record = true, version = '1.0.1' } = {}) {
  const { cwd, git, put, command, env } = repo;
  const upstream = join(cwd, '.git/upstream');
  git('clone', '--quiet', '--bare', cwd, upstream);
  git('remote', 'add', 'origin', upstream);
  git('checkout', '--quiet', '--detach', source);
  if (record) command(['release', version, source]);
  for (const name of ['surface', 'sdk', 'runtime-linux-x64', 'runtime-darwin-arm64', 'relayflows']) {
    put(`packages/${name}/package.json`, `{"version":"${version}"}\n`);
  }
  const result = spawnSync('bash', [pushRelease], {
    cwd, encoding: 'utf8',
    env: { ...process.env, ...env, NEW_VERSION: version, RELEASE_BRANCH: 'main' },
  });
  return { result, remote: (...args) => git('--git-dir', upstream, ...args) };
}

test('push-release puts the version, changelog and tag on an unmoved main', (t) => {
  const repo = repository(t, [{ number: 42, title: 'fix: Ship this' }]);
  const { result, remote } = release(repo, repo.shas[0]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(remote('rev-parse', 'main'), remote('rev-parse', 'v1.0.1^{commit}'));
  assert.equal(remote('show', '-s', '--format=%s', 'main'), 'chore(release): v1.0.1');
  assert.match(remote('show', 'main:CHANGELOG.md'), /## \[1\.0\.1\][\s\S]*#42/);
  repo.command(['check']);
});

test('push-release merges into a main that recorded PRs during the release', (t) => {
  const repo = repository(t, [
    { number: 42, title: 'fix: Ship this' },
    { number: 43, title: 'feat: Merged during the release' },
  ]);
  const { git, command, commit, read, shas, put } = repo;
  // The Changelog workflow saw a later title for the PR that the release ships.
  command(['collect', shas[1]]);
  const name = 'changelog.d/pr-2026-12-10-42.json';
  put(name, read(name).replace('Ship this', 'Retitled'));
  command(['render']);
  const moved = commit('chore(changelog): record merged pull requests [skip ci]');

  const { result, remote } = release(repo, shas[0]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(remote('rev-parse', 'main^1'), moved);
  assert.equal(remote('rev-parse', 'main^2'), remote('rev-parse', 'v1.0.1^{commit}'));
  assert.equal(remote('show', 'main:packages/sdk/package.json'), '{"version":"1.0.1"}');
  const section = (ref) => remote('show', `${ref}:CHANGELOG.md`).split('## [1.0.1]')[1];
  assert.match(section('v1.0.1'), /Ship this/);
  assert.equal(section('main'), section('v1.0.1'));
  assert.doesNotMatch(remote('show', 'v1.0.1:CHANGELOG.md'), /#43/);
  assert.match(remote('show', 'main:CHANGELOG.md'), /Unreleased - Minor\][\s\S]*#43[\s\S]*## \[1\.0\.1\]/);
  command(['check']);
  // The next run still finds #43 by walking main from the release source.
  command(['release', '1.1.0', git('rev-parse', 'HEAD')]);
  const next = JSON.parse(read('changelog.d/release-1.1.0.json'));
  assert.deepEqual(next.pullRequests.map(({ number }) => number), [43]);
});

test('push-release stops on a package conflict and pushes nothing', (t) => {
  const repo = repository(t, [{ number: 42, title: 'fix: Ship this' }]);
  repo.put('packages/sdk/package.json', '{"version":"1.0.0","dependencies":{}}\n');
  const moved = repo.commit('PR #43');
  const { result, remote } = release(repo, repo.shas[0]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /::error::packages\/sdk\/package\.json changed on main/);
  assert.equal(remote('rev-parse', 'main'), moved);
  assert.equal(remote('tag'), '');
});

test('push-release without a changelog record leaves the changelog alone', (t) => {
  const repo = repository(t, [{ number: 42, title: 'fix: Still pending' }]);
  const { result, remote } = release(repo, repo.shas[0], { record: false, version: '1.0.1-beta.0' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(remote('diff', '--name-only', 'main^', 'main', '--', 'CHANGELOG.md', 'changelog.d'), '');
  assert.equal(existsSync(join(repo.cwd, 'changelog.d/release-1.0.1-beta.0.json')), false);
});
