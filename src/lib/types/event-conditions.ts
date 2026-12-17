import { EVENT_TYPES, type KnownEventType } from "./events";

export const EVENT_OPERATORS = {
  EQ: "eq",
  NE: "ne",
  GT: "gt",
  GTE: "gte",
  LT: "lt",
  LTE: "lte",
} as const;

export const MAX_EVENT_CONDITIONS = 5;
export const MAX_EVENT_CONDITION_TEXT_LENGTH = 100;

type EventOperatorType = (typeof EVENT_OPERATORS)[keyof typeof EVENT_OPERATORS];

type EventFieldType = { key: string; label: string } & (
  | { kind: "number"; unit: "seconds" | "tickets" | "agents" }
  | { kind: "string"; group: "agentId" | "state" }
  | { kind: "boolean" }
);

const fieldsByEventType = new Map<string, readonly EventFieldType[]>(Object.entries({
  [EVENT_TYPES.QUEUE_SNAPSHOT]: [
    { key: "tickets_waiting", label: "Tickets waiting", kind: "number", unit: "tickets" },
    { key: "longest_wait_sec", label: "Longest wait (seconds)", kind: "number", unit: "seconds" },
    { key: "sla_target_sec", label: "SLA target (seconds)", kind: "number", unit: "seconds" },
    { key: "agents_available", label: "Agents available", kind: "number", unit: "agents" },
    { key: "agents_on_call", label: "Agents on call", kind: "number", unit: "agents" },
    { key: "volume_last_15m", label: "Ticket volume (last 15 min)", kind: "number", unit: "tickets" },
    { key: "volume_forecast_next_15m", label: "Forecast ticket volume (next 15 min)", kind: "number", unit: "tickets" },
  ],
  [EVENT_TYPES.AGENT_STATE_CHANGE]: [
    { key: "agent_id", label: "Agent ID", kind: "string", group: "agentId" },
    { key: "previous_state", label: "Previous state", kind: "string", group: "state" },
    { key: "previous_state_duration_sec", label: "Previous state duration (seconds)", kind: "number", unit: "seconds" },
    { key: "new_state", label: "New state", kind: "string", group: "state" },
  ],
  [EVENT_TYPES.ADHERENCE_CHECK]: [
    { key: "agent_id", label: "Agent ID", kind: "string", group: "agentId" },
    { key: "scheduled_state", label: "Scheduled state", kind: "string", group: "state" },
    { key: "actual_state", label: "Actual state", kind: "string", group: "state" },
    { key: "in_violation", label: "In violation", kind: "boolean" },
  ],
} satisfies Record<KnownEventType, EventFieldType[]>));

const equalityOperators: readonly EventOperatorType[] = [EVENT_OPERATORS.EQ, EVENT_OPERATORS.NE];

export function getEventFields(eventType: string) {
  return fieldsByEventType.get(eventType) ?? [];
}

export function getEventOperators(field: EventFieldType): readonly EventOperatorType[] {
  return field.kind === "number" ? Object.values(EVENT_OPERATORS) : equalityOperators;
}

export function canCompareEventFields(left: EventFieldType, right: EventFieldType) {
  if (left.key === right.key) return false;
  if (left.kind === "number" && right.kind === "number") return left.unit === right.unit;
  if (left.kind === "string" && right.kind === "string") return left.group === right.group;
  return left.kind === "boolean" && right.kind === "boolean";
}
