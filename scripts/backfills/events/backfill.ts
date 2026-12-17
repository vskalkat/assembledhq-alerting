import { open } from "node:fs/promises";
import { inArray } from "drizzle-orm";
import { z } from "zod";
import { EVENT_TYPES } from "@/lib/types/events";
import type { getDb } from "@/server/db";
import { eventQueues, events, queues } from "@/server/db/schema";

const batchSize = 500;
const queueNames = new Map([
  ["billing", "Billing"],
  ["tier_2", "Tier 2"],
  ["vip", "VIP"],
]);

const identifier = z.string().min(1);
const feedEventSchema = z.looseObject({
  event_id: identifier,
  type: identifier,
  ts: z.iso.datetime({ offset: true }),
  queue_id: identifier.nullish(),
  queue_ids: z.array(identifier).nullish(),
  agent_id: identifier.nullish(),
});

type DatabaseType = ReturnType<typeof getDb>;
type EventToImportType = {
  payload: z.infer<typeof feedEventSchema>;
  queueExternalIds: string[];
};

function parseEvent(line: string, location: string): EventToImportType {
  let data: unknown;
  try {
    data = JSON.parse(line);
  } catch (error) {
    throw new Error(`${location}: Invalid JSON.`, { cause: error });
  }

  const result = feedEventSchema.safeParse(data);
  if (!result.success) {
    const details = result.error.issues
      .map(({ path, message }) => `${path.join(".") || "event"}: ${message}`)
      .join(", ");
    throw new Error(`${location}: ${details}`);
  }

  const payload = result.data;
  const queueExternalIds = new Set(payload.queue_ids ?? []);
  if (payload.queue_id) queueExternalIds.add(payload.queue_id);
  if (payload.type === EVENT_TYPES.QUEUE_SNAPSHOT && queueExternalIds.size !== 1) {
    throw new Error(`${location}: A queue snapshot must reference exactly one queue.`);
  }

  return { payload, queueExternalIds: [...queueExternalIds] };
}

async function insertBatch(db: DatabaseType, batch: EventToImportType[]) {
  const eventsById = new Map<string, EventToImportType>();
  for (const event of batch) {
    const { event_id: eventId } = event.payload;
    if (!eventsById.has(eventId)) eventsById.set(eventId, event);
  }

  const uniqueEvents = [...eventsById.values()].sort((left, right) =>
    left.payload.event_id.localeCompare(right.payload.event_id),
  );

  return db.transaction(async (tx) => {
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
  });
}

export async function backfillEvents(db: DatabaseType, filePath: string) {
  const file = await open(filePath);
  let lineNumber = 0;
  let eventsRead = 0;
  const totals = { queuesCreated: 0, eventsInserted: 0 };
  const batch: EventToImportType[] = [];

  async function flushBatch() {
    const inserted = await insertBatch(db, batch);
    totals.queuesCreated += inserted.queuesCreated;
    totals.eventsInserted += inserted.eventsInserted;
    batch.length = 0;
  }

  try {
    for await (const line of file.readLines({ encoding: "utf8", autoClose: false })) {
      lineNumber++;
      if (!line.trim()) continue;

      batch.push(parseEvent(line, `${filePath}:${lineNumber}`));
      eventsRead++;
      if (batch.length === batchSize) await flushBatch();
    }
    if (batch.length) await flushBatch();
  } finally {
    await file.close();
  }

  return { ...totals, eventsRead, duplicatesSkipped: eventsRead - totals.eventsInserted };
}
