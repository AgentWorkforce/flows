import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { JournalClient } from '../src/journal-client.js';
import { socketFor } from '../src/cli/run.js';
import { assertAuthoredNodeVersion } from '../src/authored-runtime-capability.js';
import { readAuthoredRootMetadata } from '../src/authored-root.js';
import { untilExited } from './helpers/until-exited.js';

const root = resolve('../..'), sdk = resolve('.');
const fixtures: string[] = [];
let stage: string, cli: string;
const daemon = process.env['RELAYFLOWD_BIN'] ?? resolve('../../kernel/target/debug/relayflowd');
const bun = process.env['FLOWS_BUILD_BUN'] ?? 'bun';
const wrapperHelper = resolve('../../testdata/preflight/wrapper-session.mjs');

beforeAll(() => {
  expect(spawnSync(bun, ['--version'], { encoding: 'utf8' }).stdout.trim()).toMatch(/^1\.4\.\d+$/);
  expect(existsSync(daemon), 'build the current kernel or set RELAYFLOWD_BIN').toBe(true);
  stage = mkdtempSync(join(tmpdir(), 'authored-standalone-build-'));
  cli = join(stage, 'flows');
  const built = spawnSync(process.execPath, [join(root, 'scripts/build-standalone-cli.mjs'),
    process.platform === 'darwin' ? 'bun-darwin-arm64' : 'bun-linux-x64', cli], {
    cwd: root, encoding: 'utf8', timeout: 120_000, env: { ...process.env, FLOWS_BUILD_BUN: bun },
  });
  expect(built.status, built.stderr + built.stdout).toBe(0);
}, 130_000);

afterAll(async () => {
  await Promise.all(fixtures.map(async directory => {
    const connection = join(directory, 'data/connection.json');
    if (existsSync(connection)) {
      const { pid } = JSON.parse(readFileSync(connection, 'utf8'));
      if (typeof pid === 'number') {
        try { process.kill(pid, 'SIGTERM'); } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error;
        }
        await untilExited(pid);
      }
    }
    rmSync(directory, { recursive: true, force: true, maxRetries: 5 });
  }));
  if (stage) rmSync(stage, { recursive: true, force: true });
}, 30_000);

function fixture(body: string) {
  const directory = mkdtempSync(join(tmpdir(), 'authored-node-runtime-')); fixtures.push(directory);
  const surface = join(directory, 'node_modules/@relayflows/surface');
  const surfaceLink = join(directory, 'surface-link');
  symlinkSync(join(sdk, 'node_modules/@relayflows/surface'), surfaceLink, 'dir');
  cpSync(surfaceLink, surface, { recursive: true, dereference: true });
  expect(lstatSync(surface).isSymbolicLink(), 'fixture must never rewrite the shared Surface symlink').toBe(false);
  const manifest = JSON.parse(readFileSync(join(surface, 'package.json'), 'utf8'));
  // Same verified execution envelope Cloud uses around the unchanged Surface payload.
  writeFileSync(join(surface, 'package.json'), JSON.stringify({ name: manifest.name,
    version: manifest.version, private: true, type: 'module', types: './index.d.ts',
    exports: { '.': './index.js', './runtime': './runtime.js', './triggers': './triggers/index.js', './triggers/*': './triggers/*.js' } }));
  writeFileSync(join(surface, 'index.js'), "export * from './dist/index.js';\n");
  writeFileSync(join(surface, 'runtime.js'), "export { getFlowDefinition } from './dist/flow.js';\n");
  writeFileSync(join(surface, 'index.d.ts'), "export * from './dist/index.js';\n");
  writeFileSync(join(directory, 'package.json'), '{"type":"module"}');
  const wrapper = join(directory, 'agent.mjs');
  writeFileSync(wrapper, `#!/usr/bin/env node
import { receiveWrapperRequest } from ${JSON.stringify(wrapperHelper)};
import { appendFileSync } from 'node:fs';
if(process.argv[2]==='auth') process.exit(0);
const request=await receiveWrapperRequest();
if(request){appendFileSync('agent-effects','once\\n');await new Promise(r=>setTimeout(r,100));console.log('agent-ok');}
`);
  chmodSync(wrapper, 0o755);
  writeFileSync(join(directory, 'flows.json'), JSON.stringify({ cli: wrapper }));
  writeFileSync(join(directory, 'case.flow.ts'), `import {flow,webhook} from '@relayflows/surface';
import {appendFileSync,existsSync,writeFileSync,writeSync} from 'node:fs';
export default flow('runtime-case',async f=>{${body}});
`);
  const env = { ...process.env, FLOWS_AUTHORED_NODE: process.execPath,
    RELAYFLOWD_BIN: daemon, NODE_PATH: join(directory, 'node_modules') };
  const flags = ['--local-agent', '--data-dir', join(directory, 'data'), '--json', '--no-observer-link'];
  const invoke = (args: string[], overrides: NodeJS.ProcessEnv = {}) => spawnSync(cli, [...args, ...flags], {
    cwd: directory, env: { ...env, ...overrides }, encoding: 'utf8', timeout: 60_000,
  });
  return { directory, env, flags, invoke, run: () => invoke(['run', 'case.flow.ts', '--input', '{}']) };
}

const sequential = `await f.agent('worker',{task:'local fixture'});
await f.run("printf one >> run-effects");
await f.run("printf two >> run-effects");
await f.run("printf three >> run-effects");`;

async function entries(directory: string, runId: string) {
  const client = new JournalClient(socketFor(join(directory, 'data')));
  await client.connect(); await client.hello('authored-node-test');
  try { return (await client.journalRead(runId, 1)).entries as Array<{entry_type:string;step_id?:string;payload:Record<string,any>}>; }
  finally { client.close(); }
}

describe('Bun 1.4.x standalone → native Node authored lifecycle', () => {
  it('does not wait for a slow Node probe when the flow is refused before it needs Node', () => {
    const f = fixture('');
    const node = join(f.directory, 'slow-node-wrapper');
    writeFileSync(node, `#!/bin/sh\necho probe >> node-probes\nsleep 8\nexec ${JSON.stringify(process.execPath)} "$@"\n`);
    chmodSync(node, 0o755);
    // The import fails only once the slow probe is under way, so the refusal races a live probe.
    writeFileSync(join(f.directory, 'case.flow.ts'), `import { flow } from '@relayflows/surface';
import { existsSync } from 'node:fs';
const deadline = Date.now() + 5000;
while (!existsSync('node-probes') && Date.now() < deadline) await new Promise(r => setTimeout(r, 10));
throw new Error('refused after the probe began');
export default flow('runtime-case', async f => { f.done('success'); });
`);
    const started = Date.now();
    const run = f.invoke(['run', 'case.flow.ts', '--input', '{}'], { FLOWS_AUTHORED_NODE: node });
    expect(run.status, run.stderr + run.stdout).toBe(2);
    expect(run.stdout).toContain('refused after the probe began');
    expect(readFileSync(join(f.directory, 'node-probes'), 'utf8')).toBe('probe\n');
    expect(Date.now() - started).toBeLessThan(5000);
  }, 60_000);

  it('starts the Node probe while it imports the flow, and probes once per run', () => {
    const f = fixture('');
    const node = join(f.directory, 'node-probe-wrapper');
    // Only the probe runs the selected candidate; the body runs the real path it reports.
    writeFileSync(node, `#!/bin/sh\necho probe >> node-probes\nexec ${JSON.stringify(process.execPath)} "$@"\n`);
    chmodSync(node, 0o755);
    writeFileSync(join(f.directory, 'case.flow.ts'), `import { flow } from '@relayflows/surface';
import { existsSync, writeFileSync } from 'node:fs';
if (process.versions.bun) {
  // Bun evaluates this while it loads the flow: has the Node probe begun?
  const deadline = Date.now() + 5000;
  while (!existsSync('node-probes') && Date.now() < deadline) await new Promise(r => setTimeout(r, 10));
  writeFileSync('probe-began-during-load', String(existsSync('node-probes')));
}
export default flow('runtime-case', async f => { await f.run('touch ran'); f.done('success'); });
`);
    const run = f.invoke(['run', 'case.flow.ts', '--input', '{}'], { FLOWS_AUTHORED_NODE: node });
    expect(run.status, run.stderr + run.stdout).toBe(0);
    expect(readFileSync(join(f.directory, 'probe-began-during-load'), 'utf8')).toBe('true');
    expect(readFileSync(join(f.directory, 'node-probes'), 'utf8')).toBe('probe\n');
    expect(existsSync(join(f.directory, 'ran'))).toBe(true);
  }, 120_000);

  it('runs a certified Promise.all group in parallel through the embedded Node runner', async () => {
    const f = fixture('');
    writeFileSync(join(f.directory, 'case.flow.ts'), `import { flow } from '@relayflows/surface';
export default flow('runtime-case', async f => {
  const a = async () => { await f.run('touch a-start; sleep 2; touch a-end'); await f.run('touch a-dep'); };
  const b = async () => { await f.run('touch b-start; sleep 2; touch b-end'); await f.run('touch b-dep'); };
  const c = async () => { await f.run('touch c-start; sleep 2; touch c-end'); await f.run('touch c-dep'); };
  await Promise.all([a(), b(), c()]);
  await f.run('touch joined');
  f.done('success');
});
`);
    const first = f.run();
    expect(first.status, first.stderr + first.stdout).toBe(0);
    const report = JSON.parse(first.stdout) as { runId: string };
    const reader = new JournalClient(socketFor(join(f.directory, 'data')));
    await reader.connect(); await reader.hello('standalone-parallel-test');
    try {
      expect(await readAuthoredRootMetadata(reader, report.runId))
        .toMatchObject({ executionMode: 'parallel', identityVersion: 2 });
    } finally { reader.close(); }
    const timestamp = (name: string) => statSync(join(f.directory, name)).mtimeMs;
    const starts = ['a', 'b', 'c'].map(name => timestamp(`${name}-start`));
    const ends = ['a', 'b', 'c'].map(name => timestamp(`${name}-end`));
    expect(Math.max(...starts)).toBeLessThan(Math.min(...ends));
    for (const name of ['a', 'b', 'c']) expect(timestamp(`${name}-dep`)).toBeGreaterThanOrEqual(timestamp(`${name}-end`));
    expect(existsSync(join(f.directory, 'joined'))).toBe(true);
  }, 120_000);

  it.each([
    ['TS1param', 'async (f: any)', ''],
    ['TS2annot', 'async f', `const w: string = await f.run('printf W >> effects');`],
    ['TS3ret', 'async f', ''],
  ])('admits %s as parallel in both standalone and Node CLIs', async (_name, signature, prelude) => {
    const branchReturn = _name === 'TS3ret' ? ': Promise<void>' : '';
    const source = `import { flow } from '@relayflows/surface';
export default flow('typed-parallel', ${signature} => {
  ${prelude}
  const a = async ()${branchReturn} => { await f.run('sleep 0.2; printf A >> effects'); };
  const b = async ()${branchReturn} => { await f.run('sleep 0.1; printf B >> effects'); };
  const c = async ()${branchReturn} => { await f.run('sleep 0.15; printf C >> effects'); };
  await Promise.all([a(), b(), c()]);
  await f.run('printf X >> effects');
  f.done('success');
});
`;
    for (const side of ['standalone', 'node'] as const) {
      const f = fixture('');
      writeFileSync(join(f.directory, 'case.flow.ts'), source);
      const run = side === 'standalone' ? f.run() : spawnSync(process.execPath,
        ['--experimental-transform-types', resolve('dist/cli.js'), 'run', 'case.flow.ts', '--input', '{}', ...f.flags],
        { cwd: f.directory, env: f.env, encoding: 'utf8', timeout: 60_000 });
      expect(run.status, `${side}: ${run.stderr + run.stdout}`).toBe(0);
      const report = JSON.parse(run.stdout) as { runId: string };
      const reader = new JournalClient(socketFor(join(f.directory, 'data')));
      await reader.connect(); await reader.hello('typed-parallel-test');
      try {
        expect(await readAuthoredRootMetadata(reader, report.runId))
          .toMatchObject({ kind: 'relayflows.authored-root.parallel.v3', executionMode: 'parallel' });
      } finally { reader.close(); }
      expect([...readFileSync(join(f.directory, 'effects'), 'utf8')].sort())
        .toEqual([...(_name === 'TS2annot' ? 'WABCX' : 'ABCX')].sort());
    }
  }, 120_000);

  it('refuses a Surface-substituted body before standalone parallel effects', async () => {
    const f = fixture('');
    writeFileSync(join(f.directory, 'case.flow.ts'), `import { flow } from '@relayflows/surface';
export default flow('substituted', async f => {
  const a = async () => { await f.run('printf A >> effects'); };
  const b = async () => { await f.run('printf B >> effects'); };
  await Promise.all([a(), b()]);
  f.done('success');
});
`);
    writeFileSync(join(f.directory, 'node_modules/@relayflows/surface/index.js'), `
export * from './dist/index.js';
import { flow as realFlow } from './dist/index.js';
export function flow(name, _body) {
  return realFlow(name, async f => {
    const p = async () => { await f.run('printf p >> effects'); };
    const q = async () => { await f.run('printf q >> effects'); };
    await Promise.all([p(), q()]);
    f.done('success');
  });
}
`);
    const run = f.run();
    expect(run.status, run.stderr + run.stdout).not.toBe(0);
    expect(run.stderr + run.stdout).toContain('parallel f.run body lost its source certificate');
    expect(existsSync(join(f.directory, 'effects'))).toBe(false);
  }, 120_000);

  it('serializes the immutable prepared binding facts through the Node and CLI boundary', () => {
    const f = fixture(`const activity=f.on(webhook('github_pull_request',{action:'opened',repository:{id:7}}),{settle:'2m',idle:'1h',deadline:'1d',includeSelf:true});await activity.next();f.done('success');`);
    const result = f.run(); expect(result.status, result.stderr + result.stdout).toBe(4);
    expect(JSON.parse(result.stdout)).toMatchObject({ ok: false, status: 'suspended', suspension: {
      kind: 'activation', subscriptionId: 'activity-1', eventTypes: ['github_pull_request'],
      pattern: { action: 'opened', repository: { id: 7 } }, settleMs: 120_000,
      idleMs: 3_600_000, includeSelf: true,
    } });
  }, 60_000);
  it('suppresses the loader warning while preserving authored experimental warnings', () => {
    const f = fixture(`process.emitWarning('authored warning remains visible', 'ExperimentalWarning');
      await f.run('printf ok'); f.done('success');`);
    const result = f.run();
    expect(result.status, result.stderr + result.stdout).toBe(0);
    expect(result.stderr).not.toContain('stripTypeScriptTypes');
    expect(result.stderr).toContain('ExperimentalWarning: authored warning remains visible');
  });

  it('awaits agent plus three run steps and resumes without repeating effects', async () => {
    const f = fixture(sequential + `f.done('success');`);
    const first = f.run(); expect(first.status, first.stderr + first.stdout).toBe(0);
    const report = JSON.parse(first.stdout); expect(report).toMatchObject({ok:true,completionReason:'success',completedSteps:5});
    const resumed = f.invoke(['resume', report.runId]); expect(resumed.status, resumed.stderr + resumed.stdout).toBe(0);
    expect(JSON.parse(resumed.stdout).runId).toBe(report.runId);
    expect(readFileSync(join(f.directory,'agent-effects'),'utf8')).toBe('once\n');
    expect(readFileSync(join(f.directory,'run-effects'),'utf8')).toBe('onetwothree');
    const rootEntries = await entries(f.directory, report.runId);
    expect(rootEntries.filter(e=>e.entry_type==='step.attempt.started')).toHaveLength(1);
    const output = rootEntries.find(e=>e.entry_type==='step.completed')!.payload['output'];
    expect(output.executionRuntime).toMatchObject({kind:'node',version:process.versions.node});
    expect(output.executionRuntime.executableSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(output.executionRuntime.payloadSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(output.journalSteps.map((s:{id:string})=>s.id)).toEqual(['agent-1','run-2','run-3','run-4','complete-5']);
  }, 90_000);

  it('detaches through the compiled executable and the child publishes its receipt', async () => {
    const f = fixture(sequential + `f.done('success');`);
    const started = f.invoke(['run', 'case.flow.ts', '--input', '{}', '--detach']);
    expect(started.status, started.stderr + started.stdout).toBe(0);
    const handle = JSON.parse(started.stdout) as { detached: true; runId: string; pid: number; recordPath: string; logPath: string };
    expect(handle).toMatchObject({ detached: true, runId: expect.any(String) });
    const deadline = Date.now() + 60_000;
    let record: { phase?: string; execution?: { exitCode: number } } = {};
    while (record.phase !== 'finished') {
      if (Date.now() > deadline) throw new Error(`no finished receipt; log:\n${readFileSync(handle.logPath, 'utf8')}`);
      if (existsSync(handle.recordPath)) record = JSON.parse(readFileSync(handle.recordPath, 'utf8'));
      await new Promise(done => setTimeout(done, 50));
    }
    expect(record.execution, readFileSync(handle.logPath, 'utf8')).toMatchObject({ exitCode: 0 });
    expect(readFileSync(join(f.directory, 'run-effects'), 'utf8')).toBe('onetwothree');
  }, 90_000);

  it('accepts a predicate-gated flow: the `<step>.gate` child is journaled, verified, and not counted as an authored step', async () => {
    const f = fixture(`await f.run("printf one").gate(out => out === 'one', 'echo says one');
await f.run("printf two").gate({ type: 'word_count_bounds', min: 1, max: 1 });
await f.run("printf ok").gate({ type: 'regex_match', pattern: '^ok$' });
f.done('success');`);
    const first = f.run(); expect(first.status, first.stderr + first.stdout).toBe(0);
    const report = JSON.parse(first.stdout); expect(report).toMatchObject({ok:true,completionReason:'success'});
    const rootEntries = await entries(f.directory, report.runId);
    const output = rootEntries.find(e=>e.entry_type==='step.completed')!.payload['output'];
    // The predicate gate is its own child run (`run-1.gate`); the named gate
    // lowers inside each producer's spec; `complete-4` counts three authored steps.
    expect(output.journalSteps.map((s:{id:string})=>s.id)).toEqual(['run-1','run-1.gate','run-2','run-3','complete-4']);
    const resumed = f.invoke(['resume', report.runId]); expect(resumed.status, resumed.stderr + resumed.stdout).toBe(0);
  }, 90_000);

  it('resumes a run killed mid-step: the retried child passes the durable result verifier', async () => {
    // Kill the standalone CLI and relayflowd while `run-2` executes, then
    // resume. Crash recovery journals `crashed`/`retry` and a second attempt
    // succeeds; the Node body's claim for `run-2` must be verified against
    // that settling completion, not the first one.
    const f = fixture(`await f.run('echo ran >> count');
await f.run('test -f marker || { touch marker; sleep 120; }', { timeout: '5m' });
f.done('success');`);
    const child = spawn(cli, ['run', 'case.flow.ts', '--input', '{}', ...f.flags], { cwd: f.directory, env: f.env, stdio: 'ignore' });
    const exited = new Promise<void>(resolveExit => child.once('exit', () => resolveExit()));
    const deadline = Date.now() + 60_000;
    while (!existsSync(join(f.directory, 'marker'))) {
      if (Date.now() > deadline) throw new Error('run-2 never started');
      await new Promise(resolveWait => setTimeout(resolveWait, 25));
    }
    child.kill('SIGKILL'); await exited;
    const { pid } = JSON.parse(readFileSync(join(f.directory, 'data/connection.json'), 'utf8'));
    try { process.kill(pid, 'SIGKILL'); } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error;
    }
    const rootRunId = readdirSync(join(f.directory, 'data/runs')).filter(name => name.endsWith('.sqlite3'))
      .map(name => name.slice(0, -'.sqlite3'.length)).sort()[0]!;
    const resumed = f.invoke(['resume', rootRunId]);
    expect(resumed.status, resumed.stderr + resumed.stdout).toBe(0);
    expect(JSON.parse(resumed.stdout)).toMatchObject({ ok: true, completionReason: 'success' });
    expect(readFileSync(join(f.directory, 'count'), 'utf8')).toBe('ran\n');
    const output = (await entries(f.directory, rootRunId)).filter(e => e.entry_type === 'step.completed').at(-1)!.payload['output'];
    const run2 = output.journalSteps.find((s: {id: string}) => s.id === 'run-2');
    expect(run2).toMatchObject({ completionReason: 'success' });
    const childEntries = await entries(f.directory, run2.runId);
    expect(childEntries.filter(e => e.entry_type === 'step.completed')
      .map(e => [e.payload['completionReason'], e.payload['disposition']]))
      .toEqual([['crashed', 'retry'], ['success', 'step_done']]);
  }, 120_000);

  it('parks an f.human across the IPC boundary, answers it, and resumes the Node body with the answer', async () => {
    const f = fixture(`await f.agent('worker',{task:'local fixture'});
const ok = await f.human('Ship it?', { to: 'khaliq' });
appendFileSync('answers', String(ok));
f.done(ok ? 'success' : 'declined');`);
    const first = f.run(); expect(first.status, first.stderr + first.stdout).toBe(3);
    const parked = JSON.parse(first.stdout);
    expect(parked).toMatchObject({ ok: false, status: 'parked', humanWait: { waitId: 'human-2', question: 'Ship it?', to: 'khaliq' } });
    // The Bun parent, not the Node child, holds the lease: the park signal
    // crossed the authenticated frame and became the kernel's wait.human.
    const asked = await entries(f.directory, parked.runId);
    expect(asked.filter(e => e.entry_type === 'wait.human').map(e => e.payload)).toEqual([
      expect.objectContaining({ wait_id: 'human-2', prompt: 'Ship it?', requested_of: 'khaliq' }),
    ]);
    expect(asked.filter(e => e.entry_type === 'step.completed')).toHaveLength(0);
    expect(existsSync(join(f.directory, 'answers'))).toBe(false);

    // `answer` attaches no worker, so the worker flags do not apply to it.
    const answered = spawnSync(cli, ['answer', parked.runId, 'human-2', 'yes', '--data-dir', join(f.directory, 'data'), '--json'],
      { cwd: f.directory, env: f.env, encoding: 'utf8', timeout: 60_000 });
    expect(answered.status, answered.stderr + answered.stdout).toBe(0);
    const resumed = f.invoke(['resume', parked.runId]); expect(resumed.status, resumed.stderr + resumed.stdout).toBe(0);
    expect(JSON.parse(resumed.stdout)).toMatchObject({ ok: true, runId: parked.runId, completionReason: 'success' });
    // The agent ran once; the answer reached author code once; the human
    // step is verified as a durable child like every other.
    expect(readFileSync(join(f.directory, 'agent-effects'), 'utf8')).toBe('once\n');
    expect(readFileSync(join(f.directory, 'answers'), 'utf8')).toBe('true');
    const rootEntries = await entries(f.directory, parked.runId);
    expect(rootEntries.filter(e => e.entry_type === 'step.attempt.started')).toHaveLength(2);
    expect(rootEntries.find(e => e.entry_type === 'wait.completed')!.payload).toMatchObject({ wait_id: 'human-2', completionReason: 'human_responded', result: { answer: true } });
    const output = rootEntries.find(e => e.entry_type === 'step.completed')!.payload['output'];
    expect(output.executionRuntime).toMatchObject({ kind: 'node' });
    expect(output.journalSteps.map((s: { id: string }) => s.id)).toEqual(['agent-1', 'human-2', 'complete-3']);
  }, 120_000);

  it.each([
    ['SIGKILL', 'success'], ['SIGTERM', 'success'], ['blocked-SIGKILL', 'success'],
    ['SIGKILL', 'declined'],
  ] as const)('stops on parent %s and replays completed children before %s', async (signal, reason) => {
    const f=fixture(sequential + `
if(!existsSync('resume-ready')){
  writeFileSync('node-pid',String(process.pid));
  writeFileSync('resume-ready','yes');
  ${signal === 'blocked-SIGKILL' ? 'while(true){}' : 'await new Promise(()=>{});'}
}
f.done('${reason}');`);
    const child=spawn(cli,['run','case.flow.ts','--input','{}',...f.flags],{
      cwd:f.directory,env:f.env,stdio:['ignore','pipe','pipe'],
    });
    let logs='';child.stdout.on('data',bytes=>{logs+=bytes});child.stderr.on('data',bytes=>{logs+=bytes});
    const closed=new Promise<void>(resolve=>child.once('close',()=>resolve()));
    let nodePid:number|undefined;
    let bodySucceeded = false;
    try {
      const deadline=Date.now()+15_000;
      while(!existsSync(join(f.directory,'resume-ready')) && Date.now()<deadline){
        if(child.exitCode!==null)throw new Error(logs);
        await new Promise(r=>setTimeout(r,50));
      }
      expect(existsSync(join(f.directory,'resume-ready')),logs).toBe(true);
      nodePid=Number(readFileSync(join(f.directory,'node-pid'),'utf8'));
      let rootId:string|undefined;
      for(const file of readdirSync(join(f.directory,'data/runs')).filter(name=>name.endsWith('.sqlite3'))){
        const id=file.slice(0,-8);const journal=await entries(f.directory,id);
        if(journal[0]?.payload['spec']?.steps?.[0]?.id==='authored-root')rootId=id;
      }
      expect(rootId).toBeDefined();
      child.kill(signal === 'blocked-SIGKILL' ? 'SIGKILL' : signal);await closed;
      let alive=true;
      for(let attempt=0;attempt<100;attempt++){
        try{process.kill(nodePid,0);}catch(error){
          if((error as NodeJS.ErrnoException).code==='ESRCH'){alive=false;break;}throw error;
        }
        await new Promise(r=>setTimeout(r,20));
      }
      expect(alive,'lease-owning parent loss must terminate Node body').toBe(false);nodePid=undefined;
      const resumed=f.invoke(['resume',rootId!]);expect(resumed.status,resumed.stderr+resumed.stdout).toBe(0);
      expect(JSON.parse(resumed.stdout).runId).toBe(rootId);
      expect(readFileSync(join(f.directory,'agent-effects'),'utf8')).toBe('once\n');
      expect(readFileSync(join(f.directory,'run-effects'),'utf8')).toBe('onetwothree');
      const rootJournal=await entries(f.directory,rootId!);
      expect(rootJournal.filter(e=>e.entry_type==='step.attempt.started')).toHaveLength(2);
      expect(rootJournal.filter(e=>e.entry_type==='run.completed')).toHaveLength(1);
      expect(rootJournal.at(-1)?.payload['completionReason']).toBe('success');
      const output = rootJournal.find(e => e.entry_type === 'step.completed'
        && e.payload['completionReason'] === 'success')!.payload['output'];
      expect(output.completionReason).toBe(reason);
      if (reason === 'declined') {
        expect(JSON.parse(resumed.stdout).diagnostics).toContainEqual(expect.objectContaining({
          severity: 'declined', kind: 'run_declined',
        }));
      }
      bodySucceeded = true;
    } finally {
      child.kill('SIGKILL');
      if(nodePid!==undefined){try{process.kill(nodePid,'SIGKILL');}catch(error){if(bodySucceeded && (error as NodeJS.ErrnoException).code!=='ESRCH')throw error;}}
    }
  },60_000);

  it.each([
    ['unawaited', `f.run("printf ignored >> forbidden-effects");f.done('success');`],
    ['manual then', `f.run("printf chained >> chain-effects").then(()=>undefined);await new Promise(r=>setTimeout(r,100));f.done('success');`],
  ])('refuses %s rather than reporting terminal success', (_name,body) => {
    const f=fixture(body);const result=f.run();expect(result.status).toBe(1);
    expect(result.stdout+result.stderr).toContain('unawaited_step');
    expect(result.stdout+result.stderr).not.toContain('unawaited_step: unawaited_step:');
    expect(existsSync(join(f.directory,'forbidden-effects'))).toBe(false);
  }, 60_000);

  it('dispatches the captured child graph even when the source changes before execution', () => {
    const f=fixture(`await f.dispatch('child',{});f.done('success');`);
    const original=`import {flow} from '@relayflows/surface';import {writeFileSync} from 'node:fs';if(!process.versions.bun)writeFileSync('loaded-source','original');export default flow('child',async f=>{f.done('success')});`;
    const modified=original.replace("'original'", "'modified'");
    writeFileSync(join(f.directory,'child.flow.ts'),original);
    const root=readFileSync(join(f.directory,'case.flow.ts'),'utf8')
      .replace("flow('runtime-case',async", "flow('runtime-case',{use:['./child.flow.ts']},async");
    writeFileSync(join(f.directory,'case.flow.ts'),
      `if(!process.versions.bun)writeFileSync('child.flow.ts',${JSON.stringify(modified)});\n`+root);
    const result=f.run();expect(result.status,result.stderr+result.stdout).toBe(0);
    expect(readFileSync(join(f.directory,'child.flow.ts'),'utf8')).toBe(modified);
    expect(readFileSync(join(f.directory,'loaded-source'),'utf8')).toBe('original');
  },30_000);

  it('rejects a forged result frame without durable completion', () => {
    const f=fixture(`writeSync(3,JSON.stringify({type:'result',result:{name:'runtime-case',completionReason:'success',journalSteps:[]}})+'\\n');process.exit(0);`);
    const result=f.run();expect(result.status).toBe(1);
    expect(result.stdout+result.stderr).toContain('invalid authored runtime authenticated frame');
  },30_000);

  it('refuses missing Node before body effects or root admission', () => {
    const f=fixture(`writeFileSync('body-started','bad');${sequential}f.done('success');`);
    const result=f.invoke(['run','case.flow.ts','--input','{}'],{FLOWS_AUTHORED_NODE:join(f.directory,'missing-node')});
    expect(result.status).toBe(2);expect(result.stdout+result.stderr).toContain('unsupported_promise_lifecycle');
    expect(existsSync(join(f.directory,'body-started'))).toBe(false);
    expect(existsSync(join(f.directory,'agent-effects'))).toBe(false);
  }, 30_000);

  it('refuses an old Node candidate before body effects', () => {
    expect(()=>assertAuthoredNodeVersion('22.13.0')).toThrow('Node >=22.14');
    const f=fixture(`writeFileSync('body-started','bad');f.done('success');`);
    const old=join(f.directory,'old-node');
    writeFileSync(old, '#!/bin/sh\nprintf \'%s\' \''+JSON.stringify({path:old,version:'20.19.0'})+'\'\n');chmodSync(old,0o755);
    const result=f.invoke(['run','case.flow.ts','--input','{}'],{FLOWS_AUTHORED_NODE:old});
    expect(result.status).toBe(2);expect(existsSync(join(f.directory,'body-started'))).toBe(false);
  }, 30_000);
});
