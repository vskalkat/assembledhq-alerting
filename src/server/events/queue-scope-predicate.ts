import { and, eq, exists, inArray } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { eventQueues, events } from "@/server/db/schema";

export function eventQueueScopePredicate(
  db: Pick<PgDatabase<PgQueryResultHKT>, "select">,
  queueIds?: string[],
) {
  if (!queueIds?.length) return undefined;
  return exists(db.select({ queueId: eventQueues.queueId })
    .from(eventQueues)
    .where(and(eq(eventQueues.eventId, events.eventId), inArray(eventQueues.queueId, queueIds))));
}
