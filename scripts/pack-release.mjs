import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';

const [name, output = 'dist/publish'] = process.argv.slice(2);
const runtimeMatch = /^runtime-([a-z0-9]+)-([a-z0-9]+)$/.exec(name ?? '');
assert(
  ['surface', 'sdk', 'relayflows'].includes(name) || runtimeMatch !== null,
  'unknown release package',
);
// Every release package is scoped (@relayflows/<name>) except the CLI alias,
// which is published unscoped so `npm install -g relayflows` names it directly.
const expectedName = name === 'relayflows' ? 'relayflows' : `@relayflows/${name}`;
const directory = resolve(`packages/${name}`);
const destination = resolve(output);
mkdirSync(destination, { recursive: true });
const unpacked = mkdtempSync(join(tmpdir(), 'flows-release-'));
try {
  const [packed] = JSON.parse(execFileSync('npm', [
    'pack', '--ignore-scripts', '--json', '--pack-destination', destination,
  ], { cwd: stampLocalLinks(directory, join(unpacked, 'stage')), encoding: 'utf8' }));
  const archive = join(destination, packed.filename);
  execFileSync('tar', ['-xzf', archive, '-C', unpacked]);
  const root = join(unpacked, 'package');
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.name, expectedName);
  const expected = JSON.parse(readFileSync('packages/sdk/package.json', 'utf8')).version;
  assert.equal(pkg.version, expected, 'package version differs from SDK anchor');
  for (const type of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
    for (const [dependency, version] of Object.entries(pkg[type] || {})) {
      assert(!/^(file:|link:|workspace:)/.test(version), `local dependency ${dependency}`);
      if (dependency.startsWith('@relayflows/')) assert.equal(version, expected);
    }
  }
  const required = runtimeMatch !== null
    ? ['bin/relayflowd', 'bin/flows']
    : name === 'relayflows'
      ? ['bin/flows.js']
      : ['dist/index.js', 'dist/index.d.ts'];
  if (name === 'surface') required.push('dist/runtime.js', 'dist/runtime.d.ts', 'dist/signals.js', 'dist/signals.d.ts');
  if (name === 'sdk') required.push('dist/cli.js');
  for (const file of required) {
    assert(packed.files.some((entry) => entry.path === file), `missing package/${file}`);
    assert(existsSync(join(root, file)), `missing unpacked package/${file}`);
    assert(statSync(join(root, file)).size > 0, `empty package/${file}`);
  }
  for (const file of Object.values(pkg.bin || {})) {
    assert(statSync(join(root, file)).mode & 0o111, `non-executable ${file}`);
  }
  if (runtimeMatch !== null) {
    const [, platform, arch] = runtimeMatch;
    // A cross-arch repack (e.g. re-verifying runtime-darwin-arm64's tarball
    // from the linux publish job) can only assert shape, above — a foreign
    // binary cannot be executed here. Only the matching host actually runs
    // it, which is also where CI originally built and smoke-tested it.
    if (process.platform === platform && process.arch === arch) {
      execFileSync(join(root, 'bin/relayflowd'), ['--help'], { stdio: 'inherit' });
      const report = JSON.parse(execFileSync(join(root, 'bin/flows'), [
        'check', '--json', 'testdata/hello-deterministic.flow.yaml',
      ], { encoding: 'utf8' }));
      assert.equal(report.ok, true);
      assert.equal(report.path, 'testdata/hello-deterministic.flow.yaml');
    } else {
      console.log(`Skipping ${name} execution smoke: built for ${platform}-${arch}, running on ${process.platform}-${process.arch}`);
    }
  }
  console.log(`PACK_OK ${pkg.name}@${pkg.version}: ${required.map((file) => `package/${file}`).join(', ')}`);
  if (process.env.GITHUB_OUTPUT) {
    const { appendFileSync } = await import('node:fs');
    appendFileSync(process.env.GITHUB_OUTPUT, `tarball=${archive}\n`);
  }
} finally {
  rmSync(unpacked, { recursive: true, force: true });
}

/**
 * This repository links its own packages with `file:`, so they always build
 * against the same commit. Consumers need the version released alongside, so
 * pack a copy that names it and leave the checkout's manifest alone.
 */
function stampLocalLinks(source, stage) {
  const manifest = JSON.parse(readFileSync(join(source, 'package.json'), 'utf8'));
  let linked = false;
  for (const type of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
    for (const [dependency, range] of Object.entries(manifest[type] || {})) {
      if (!dependency.startsWith('@relayflows/') || !range.startsWith('file:')) continue;
      manifest[type][dependency] = JSON.parse(readFileSync(join(source, range.slice(5), 'package.json'), 'utf8')).version;
      linked = true;
    }
  }
  if (!linked) return source;
  cpSync(source, stage, { recursive: true, filter: (path) => basename(path) !== 'node_modules' });
  // npm 10 runs `prepare` on pack even with --ignore-scripts, so the copy must
  // be buildable. `files` keeps node_modules out of the tarball.
  if (existsSync(join(source, 'node_modules'))) symlinkSync(join(source, 'node_modules'), join(stage, 'node_modules'));
  writeFileSync(join(stage, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return stage;
}
