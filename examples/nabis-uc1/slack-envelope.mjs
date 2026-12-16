import { EVENT_ID, record, SLACK_TS, USER_ID } from './contracts.ts';

export const mention = /^<@[UW][A-Z0-9]{2,31}> nabis-uc1$/u;
export const decision = /^(approve|decline) (UC1-[a-f0-9]{16})$/u;

export function requireMatch(value, pattern, description) {
  if (typeof value !== 'string' || !pattern.test(value)) throw new Error(`Invalid ${description}.`);
  return value;
}

export function readEnvelope(value, config) {
  const envelope = record(value);
  const event = record(envelope.event);
  if (envelope.type !== 'event_callback' || envelope.team_id !== config.team || event.channel !== config.channel) {
    throw new Error('Event is outside the approved Slack workspace and test channel.');
  }
  if (envelope.is_ext_shared_channel === true || event.subtype !== undefined || event.bot_id !== undefined
    || event.app_id !== undefined || [event.team, event.user_team, event.source_team]
      .some(team => team !== undefined && team !== config.team)) {
    throw new Error('Expected an original message from a user in the approved workspace.');
  }
  if (event.type !== 'app_mention' && event.type !== 'message') {
    throw new Error('Expected a Slack app_mention or threaded message.');
  }
  requireMatch(event.user, USER_ID, 'Slack sender ID');
  requireMatch(event.ts, SLACK_TS, 'Slack message timestamp');
  requireMatch(envelope.event_id, EVENT_ID, 'Slack event ID');
  return { event, eventId: envelope.event_id };
}

export function socketCallback(frame, config) {
  if (frame.type !== 'events_api' || typeof frame.envelope_id !== 'string' || !frame.envelope_id) return;
  let checked;
  try { checked = readEnvelope(frame.payload, config); } catch { return; }
  const { event, eventId } = checked;
  if (event.user !== config.approver || typeof event.text !== 'string'
    || (event.type === 'app_mention'
      ? event.thread_ts !== undefined || event.text !== `<@${config.bot}> nabis-uc1`
      : !SLACK_TS.test(event.thread_ts) || !decision.test(event.text))) return;

  // Forward only the fields the local bridge needs. Slack callbacks can include
  // verification tokens, authorization details, and unrelated message metadata.
  return {
    type: 'event_callback', team_id: config.team, event_id: eventId,
    event: {
      type: event.type, channel: config.channel, user: event.user, ts: event.ts, text: event.text,
      ...(event.type === 'message' ? { thread_ts: event.thread_ts } : {}),
    },
  };
}
