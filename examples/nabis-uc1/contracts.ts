// The hosted deployment uploads only uc1.flow.ts. Keep the bridge's imports
// here while sharing the same contract with the self-contained flow source.
export {
  approvalAttribution, approvalQuestion, approverIdentity, CHANNEL_ID, EVENT_ID,
  MOCK_PROMPT_TS, orderedTasks, record, REQUEST_ID, routes, SLACK_TS, TEAM_ID, USER_ID,
  type RunInput,
} from './uc1.flow.ts';
