import { inArray } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { eventQueues, events, queues } from "@/server/db/schema";
import type { FeedEventType } from "./feed-event";

const queueNames = new Map([
  ["billing", "Billing"],
  ["tier_2", "Tier 2"],
  ["vip", "VIP"],
]);

export async function storeFeedEvents(
  tx: Pick<PgDatabase<PgQueryResultHKT>, "select" | "insert">,
  batch: FeedEventType[],
) {
  const eventsById = new Map<string, FeedEventType>();
  for (const event of batch) {
    const { event_id: eventId } = event.payload;
    if (!eventsById.has(eventId)) eventsById.set(eventId, event);
  }

  const uniqueEvents = [...eventsById.values()].sort((left, right) =>
    left.payload.event_id.localeCompare(right.payload.event_id),
  );
  if (!uniqueEvents.length) return { queuesCreated: 0, eventsInserted: 0 };

  const insertedEvents = await tx
    .insert(events)
    .values(uniqueEvents.map(({ payload }) => ({
      eventId: payload.event_id,
      type: payload.type,
      occurredAt: payload.ts,
      agentId: payload.agent_id ?? null,
      payload,
    })))
    .onConflictDoNothing({ target: events.eventId })
    .returning({ eventId: events.eventId });

  // Queue links belong to the payload that won the insert.
  const insertedIds = new Set(insertedEvents.map(({ eventId }) => eventId));
  const newEvents = uniqueEvents.filter(({ payload }) => insertedIds.has(payload.event_id));
  const orderedExternalIds = [...new Set(newEvents.flatMap((event) => event.queueExternalIds))].sort();
  if (!orderedExternalIds.length) {
    return { queuesCreated: 0, eventsInserted: insertedEvents.length };
  }

  const insertedQueues = await tx
    .insert(queues)
    .values(orderedExternalIds.map((externalId) => ({
      externalId,
      name: queueNames.get(externalId) ?? externalId,
    })))
    .onConflictDoNothing({ target: queues.externalId })
    .returning({ id: queues.id });

  const matchedQueues = await tx
    .select({ externalId: queues.externalId, id: queues.id })
    .from(queues)
    .where(inArray(queues.externalId, orderedExternalIds));
  const queueIds = new Map(matchedQueues.map(({ externalId, id }) => [externalId, id]));

  const links = newEvents.flatMap(({ payload, queueExternalIds }) =>
    queueExternalIds.map((externalId) => {
      const queueId = queueIds.get(externalId);
      if (!queueId) throw new Error(`Queue lookup failed for event ${payload.event_id}.`);
      return { eventId: payload.event_id, queueId };
    }),
  );
  await tx.insert(eventQueues).values(links);

  return { queuesCreated: insertedQueues.length, eventsInserted: insertedEvents.length };
}
