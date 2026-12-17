import { and, desc, eq, exists, gte, inArray, lt, sql } from "drizzle-orm";
import { z } from "zod";
import type { EventLogFiltersType, EventLogPageType } from "@/api/events/event-log-contract";
import { EVENT_TYPES } from "@/lib/types/events";
import type { getDb } from "@/server/db";
import { eventQueues, events, queues } from "@/server/db/schema";
import { eventConditionPredicate } from "./condition-predicate";

const pageSize = 25;
const cursorSchema = z.strictObject({
  occurredAt: z.iso.datetime({ precision: 6 }),
  eventId: z.string().min(1).refine((id) => !id.includes("\0")),
});

type EventCursorType = z.infer<typeof cursorSchema>;
type EventReaderType = Pick<ReturnType<typeof getDb>, "select">;

export function decodeEventCursor(token: string): EventCursorType | null {
  if (token.length > 8192 || !/^[\w-]+$/u.test(token)) return null;

  try {
    const decoded: unknown = JSON.parse(Buffer.from(token, "base64url").toString("utf8"));
    const result = cursorSchema.safeParse(decoded);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export async function listEventPage(
  db: EventReaderType,
  cursor?: EventCursorType,
  { start, end, eventType, queueIds, conditions = [] }: EventLogFiltersType = {},
): Promise<EventLogPageType> {
  // Preserve Postgres microseconds through the cursor rather than rounding through a JS Date.
  const occurredAtUtc = sql<string>`to_char(
    ${events.occurredAt} AT TIME ZONE 'UTC',
    'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'
  )`;
  const snapshotQueue = db
    .select({ name: queues.name })
    .from(eventQueues)
    .innerJoin(queues, eq(eventQueues.queueId, queues.id))
    .where(and(eq(eventQueues.eventId, events.eventId), eq(events.type, EVENT_TYPES.QUEUE_SNAPSHOT)))
    .orderBy(eventQueues.queueId)
    .limit(1);

  const matchingQueue = queueIds?.length
    ? db.select({ queueId: eventQueues.queueId })
        .from(eventQueues)
        .where(and(eq(eventQueues.eventId, events.eventId), inArray(eventQueues.queueId, queueIds)))
    : undefined;

  const rows = await db
    .select({
      eventId: events.eventId,
      type: events.type,
      occurredAt: occurredAtUtc,
      queueName: sql<string | null>`(${snapshotQueue})`,
      agentId: events.agentId,
      payload: events.payload,
    })
    .from(events)
    .where(and(
      start ? gte(events.occurredAt, start) : undefined,
      end ? lt(events.occurredAt, end) : undefined,
      eventType ? eq(events.type, eventType) : undefined,
      matchingQueue ? exists(matchingQueue) : undefined,
      cursor ? sql`(${events.occurredAt}, ${events.eventId}) <
                   (${cursor.occurredAt}::timestamptz, ${cursor.eventId})` : undefined,
      ...conditions.map((condition) => eventConditionPredicate(eventType ?? "", condition)),
    ))
    .orderBy(desc(events.occurredAt), desc(events.eventId))
    .limit(pageSize + 1);

  const page = rows.slice(0, pageSize);
  const lastEvent = page.at(-1);
  if (rows.length <= pageSize || !lastEvent) {
    return { events: page, nextCursor: null };
  }

  const { occurredAt, eventId } = lastEvent;
  const nextCursor = Buffer.from(JSON.stringify({ occurredAt, eventId })).toString("base64url");
  return { events: page, nextCursor };
}
