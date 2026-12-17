import { eq, gt, gte, lt, lte, ne, sql } from "drizzle-orm";
import type { EventConditionType } from "@/api/events/event-log-contract";
import { EVENT_OPERATORS, getEventFields } from "@/lib/types/event-conditions";
import { events } from "@/server/db/schema";

const comparisons = {
  [EVENT_OPERATORS.EQ]: eq,
  [EVENT_OPERATORS.NE]: ne,
  [EVENT_OPERATORS.GT]: gt,
  [EVENT_OPERATORS.GTE]: gte,
  [EVENT_OPERATORS.LT]: lt,
  [EVENT_OPERATORS.LTE]: lte,
};

function readPayloadField(key: string, kind: string) {
  const value = sql`(${events.payload} -> ${key}::text)`;
  // Missing, null and ill-typed payload values never satisfy a comparison.
  return sql`case when jsonb_typeof(${value}) = ${kind} then ${value} end`;
}

export function eventConditionPredicate(eventType: string, { field, operator, operand }: EventConditionType) {
  const definition = getEventFields(eventType).find(({ key }) => key === field);
  if (!definition) throw new Error("Cannot query an unregistered event field.");

  const left = readPayloadField(field, definition.kind);
  const right = operand.kind === "field"
    ? readPayloadField(operand.field, definition.kind)
    : sql`${JSON.stringify(operand.value)}::jsonb`;
  return comparisons[operator](left, right);
}
