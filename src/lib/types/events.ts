export const EVENT_TYPES = {
  QUEUE_SNAPSHOT: "queue_snapshot",
  AGENT_STATE_CHANGE: "agent_state_change",
  ADHERENCE_CHECK: "adherence_check",
} as const;

export type KnownEventType = (typeof EVENT_TYPES)[keyof typeof EVENT_TYPES];
