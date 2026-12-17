import { and, eq, gte, lt, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { EVENT_TYPES } from "@/lib/types/events";
import { eventQueues, events } from "@/server/db/schema";

export type QueueHealthReaderType = Pick<PgDatabase<PgQueryResultHKT>, "select">;
export type QueueTimestampRangeType = { start: string; end: string };

export function numericPayloadField(key: string) {
  const value = sql`(${events.payload} -> ${key}::text)`;
  return sql`case when jsonb_typeof(${value}) = 'number' then
    case when ${value}::numeric >= 0 then ${value}::numeric end end`;
}

export function queueSnapshotRange(queueId: string, { start, end }: QueueTimestampRangeType) {
  return and(
    eq(eventQueues.queueId, queueId),
    eq(events.type, EVENT_TYPES.QUEUE_SNAPSHOT),
    gte(events.occurredAt, start),
    lt(events.occurredAt, end),
  );
}
