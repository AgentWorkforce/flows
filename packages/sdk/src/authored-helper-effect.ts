import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { JournalClient } from './journal-client.js';
import { AuthoredFlowExecutionError, type AuthoredFlowExecutionErrorCode } from './authored-flow-error.js';
import { readCompletedStepOutput } from './authored-step-output.js';
import type { AuthoredFlowJournalStep } from './authored-flow-executor.js';
import { compileSpec, toKernelSpec } from './compile.js';
import { SPEC_SCHEMA_VERSION, type KernelAgentStep } from './spec.js';
import type { StepDispatchEvent } from './protocol.js';
import { isLeaseLost, withWorkerLease } from './worker-lease.js';
import { helperProviders, type HelperCall } from '@relayflows/surface/runtime';
import { helperWriteback, HelperDeliveryError } from './helper-writeback.js';
import { HelperWritebackPending } from './helper-receipt.js';
import { parkHelperReceipt, releaseHelperReceiptWaits } from './helper-park.js';
import { checkSlackHelpers } from './slack-preflight.js';
import { atomicJson, readSlackReceipt, receiptPath, slackWriteback, type SlackCall } from './slack-writeback.js';
import { authoredChildAdmissionKey } from './authored-admission.js';
import { NO_MODEL_COST } from './reported-cost.js';

type ProviderCall = HelperCall | SlackCall;

export function assertHelperCredentials(provider: string): void {
  const namespace = helperProviders.find(p => p.provider === provider)?.namespace;
  if (!namespace) throw new AuthoredFlowExecutionError('helper_provider.unsupported', `Unknown helper ${provider}`);
  const report = checkSlackHelpers({ header: { tools: { [namespace]: true } }, body() {} });
  if (!report.ok) {
    const diagnostic = report.diagnostics[0]!;
    throw new AuthoredFlowExecutionError(
      diagnostic.kind as AuthoredFlowExecutionErrorCode, diagnostic.message);
  }
}

/** Each helper uses the existing agent lease + effect protocol; no new kernel verb. */
export async function runHelperEffect(
  journal: JournalClient, name: string, stepId: string, call: ProviderCall,
  dataDir: string, journalSteps: AuthoredFlowJournalStep[], rootRunId?: string,
): Promise<unknown> {
  assertHelperCredentials(call.provider);
  if (call.provider === 'notion' && call.verb === 'appendBlock' && process.env.RELAYFLOWS_NOTION_MOCK !== '1') {
    throw new AuthoredFlowExecutionError('helper_provider.unsupported', 'Notion appendBlock has no upstream mount writeback route');
  }
  const admissionKey = authoredChildAdmissionKey(rootRunId, stepId);
  const stream = `${call.provider}-helper-${admissionKey?.slice(-32) ?? randomUUID()}`;
  const spec = toKernelSpec(compileSpec({
    version: SPEC_SCHEMA_VERSION, name: `${name}/${stepId}`,
    steps: [{ id: stepId, type: 'agent', instruction: JSON.stringify(call),
      maxIterations: 3, recoveryMode: 'reset',
      surfaces: { streams: [{ stream }], external: [`/${call.provider}`] } }],
  }));
  const outcome = await journal.runStart(spec, undefined, admissionKey);
  await atomicJson(join(dataDir, 'helper-runs', `${outcome.run_id}.json`), { provider: call.provider });
  await driveHelperEffect(journal, outcome.run_id, spec.steps[0] as KernelAgentStep, call, dataDir);
  const output = await readCompletedStepOutput(journal, outcome.run_id, stepId, journalSteps,
    rootRunId === undefined ? {} : { rootRunId });
  return (output as { receipt: unknown }).receipt;
}

/** Recognize only the journaled helper envelope, so ordinary agent runs keep their worker path. */
export async function resumeHelperEffect(journal: JournalClient, runId: string, dataDir: string): Promise<boolean> {
  if (!/^[A-Za-z0-9_-]+$/.test(runId) || !existsSync(join(dataDir, 'helper-runs', `${runId}.json`))) return false;
  const entries = (await journal.journalRead(runId, 1)).entries as Array<{
    entry_type: string; payload: { spec?: { steps?: KernelAgentStep[] } };
  }>;
  const steps = entries.find(entry => entry.entry_type === 'run.spawned')?.payload.spec?.steps;
  if (steps?.length !== 1) return false;
  const step = steps[0]!;
  if (step.type !== 'agent' || !step.surfaces?.streams?.[0]?.stream.includes('-helper-')) return false;
  const call = JSON.parse(step.instruction) as ProviderCall;
  if (call.type !== 'effect' || !helperProviders.some(p => p.provider === call.provider && p.supported)) return false;
  const snapshot = await journal.runGet(runId);
  if (snapshot.status === 'completed' || snapshot.status === 'failed') return true;
  assertHelperCredentials(call.provider);
  await driveHelperEffect(journal, runId, step, call, dataDir);
  return true;
}

async function driveHelperEffect(
  journal: JournalClient, runId: string, step: KernelAgentStep, call: ProviderCall, dataDir: string,
): Promise<void> {
  const client = new JournalClient(journal.socketPath);
  const stream = step.surfaces!.streams![0]!.stream;
  const pins = { workspace: [], streams: [{ stream, read_offset: 0 }] };
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const completed = new Promise<void>((yes, no) => { resolve = yes; reject = no; });
  // Observe early dispatch failures even while attach/run.resume is still pending.
  void completed.catch(() => undefined);
  let executing = false;
  client.on('step.dispatch', (dispatch: StepDispatchEvent) => {
    if (executing || dispatch.run_id !== runId || dispatch.step_id !== step.id) return;
    executing = true;
    void completeHelperDispatch(client, dispatch, call, dataDir).then(resolve, reject);
  });
  client.on('error', reject);
  try {
    await client.connect();
    await client.hello('flows-provider-helper');
    await client.workerAttach(`${call.provider}-${randomUUID()}`, ['agent'], pins, 1);
    // Answer only after this worker is attached. `event.emit` drives the next
    // attempt immediately, and a drive with no worker journals a crash.
    await releaseHelperReceiptWaits(journal, runId);
    const outcome = await journal.runResume(runId);
    if (outcome.status === 'completed') {
      // No dispatch follows a memoized effect. The authored lifecycle tracks
      // the pending promise from completed.catch() as derived work even when
      // this function returns without awaiting completed.
      resolve();
      return;
    }
    if (outcome.status === 'failed') {
      throw new AuthoredFlowExecutionError('step_failed', `Helper run ${runId} ${outcome.status}`, undefined, runId);
    }
    await completed;
  } catch (error) {
    // A lost lease belongs to the kernel's sweep and retry, not to this step.
    if (error instanceof AuthoredFlowExecutionError || isLeaseLost(error)) throw error;
    throw new AuthoredFlowExecutionError('step_failed', error instanceof Error ? error.message : 'Helper effect failed', 'worker_error', runId);
  } finally { client.close(); }
}

async function completeHelperDispatch(client: JournalClient, dispatch: StepDispatchEvent, call: ProviderCall, dataDir: string): Promise<void> {
  let output: unknown;
  try {
    output = await withWorkerLease(client, dispatch, async signal => {
      const file = receiptPath(dataDir, dispatch.run_id, dispatch.step_id);
      let receipt: unknown;
      await client.performEffect({
        runId: dispatch.run_id, stepId: dispatch.step_id, attempt: dispatch.attempt,
        idempotencyKey: dispatch.idempotency_key, surfacePath: `/${call.provider}`,
        revisionBefore: 'pending', revisionAfter: `${dispatch.run_id}:${dispatch.step_id}`,
      }, async () => {
        try { receipt = await readSlackReceipt(file); }
        catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
          receipt = await (call.provider === 'slack' && 'params' in call
            ? slackWriteback(call, dataDir, dispatch.run_id, dispatch.step_id, signal)
            : helperWriteback(call as HelperCall, dataDir, dispatch.run_id, dispatch.step_id, signal));
          await atomicJson(file, receipt);
        }
        signal.throwIfAborted();
      });
      // Also required after a confirmed election followed by a crash before step.complete.
      if (receipt === undefined) receipt = await readSlackReceipt(file);
      return { ...call, idempotencyKey: `${dispatch.run_id}:${dispatch.step_id}`, receipt };
    });
  } catch (error) {
    if (error instanceof HelperWritebackPending) {
      await parkHelperReceipt(client, dispatch, error);
      throw error;
    }
    if (!(error instanceof HelperDeliveryError)) throw error;
    await client.stepComplete(dispatch.run_id, dispatch.step_id, dispatch.attempt,
      dispatch.idempotency_key, 'worker_error', {
        output: { ...call, diagnostic: error.message },
        started_pins: dispatch.pins, end_pins: dispatch.pins, effects: [], reported_cost: NO_MODEL_COST,
      });
    return;
  }
  await client.stepComplete(dispatch.run_id, dispatch.step_id, dispatch.attempt,
    dispatch.idempotency_key, 'success', { output, started_pins: dispatch.pins, end_pins: dispatch.pins, reported_cost: NO_MODEL_COST,
      effects: [{ surface_path: `/${call.provider}`, idempotency_key: dispatch.idempotency_key }] });
}
