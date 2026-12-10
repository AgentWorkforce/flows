import { flow } from '@relayflows/surface';
interface Input { channelSegment: string; threadTs: string; request: string; requestId: string }
export default flow<Input>('local-data-request', async (f, input) => {
  if (!/^[CG][A-Z0-9]{7,}(?:__[a-z0-9-]+)?$/.test(input.channelSegment)
    || !/^\d{10,}\.\d+$/.test(input.threadTs)
    || !/^[0-9a-f]{32}$/.test(input.requestId)) throw new Error('Invalid Slack request identity');
  // Replace this fixed command with your existing LOCAL read-only query.
  // Never interpolate Slack text into a shell command or SQL.
  const aggregate = await f.run('node local-query.mjs', { timeout: '30s' });
  const result = JSON.parse(aggregate);
  if (result.rows !== 3 || result.total !== 42) throw new Error('Unexpected demo aggregate');
  const agent = await f.agent('data-analyst', {
    cli: 'codex', model: 'gpt-6-sol',
    task: `Return exactly LOCAL_AGENT_OK. Do not use tools or modify files. Synthetic aggregate: ${aggregate}`,
    maxIterations: 1,
  });
  if (!agent.summary.includes('LOCAL_AGENT_OK')) throw new Error('Local agent did not complete the proof');
  // Only this explicit summary goes to Slack, never raw records or logs.
  await f.slack.reply(input.channelSegment, input.threadTs,
    `Local proof ${input.requestId}: ${result.rows} synthetic rows; total ${result.total}. Local agent completed.`);
  f.done('success');
});
