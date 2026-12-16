import { open } from "node:fs/promises";
import { inArray } from "drizzle-orm";
import { z } from "zod";
import type { getDb } from "@/server/db";
import { events, queues } from "@/server/db/schema";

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
type FeedEventType = z.infer<typeof feedEventSchema>;

function parseEvent(line: string, location: string): FeedEventType {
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

  return result.data;
}

async function insertBatch(db: DatabaseType, batch: FeedEventType[]) {
  const eventsById = new Map<string, FeedEventType>();
  for (const event of batch) {
    if (!eventsById.has(event.event_id)) eventsById.set(event.event_id, event);
  }

  const uniqueEvents = [...eventsById.values()].sort((left, right) =>
    left.event_id.localeCompare(right.event_id),
  );
  const externalIds = new Set<string>();
  for (const event of uniqueEvents) {
    if (event.queue_id) externalIds.add(event.queue_id);
    for (const id of event.queue_ids ?? []) externalIds.add(id);
  }
  const orderedExternalIds = [...externalIds].sort();
  const queueRows = orderedExternalIds.map((externalId) => ({
    externalId,
    name: queueNames.get(externalId) ?? externalId,
  }));

  return db.transaction(async (tx) => {
    const queueIds = new Map<string, string>();
    let queuesCreated = 0;
    if (queueRows.length) {
      const insertedQueues = await tx
        .insert(queues)
        .values(queueRows)
        .onConflictDoNothing({ target: queues.externalId })
        .returning({ id: queues.id });
      queuesCreated = insertedQueues.length;

      const existingQueues = await tx
        .select({ externalId: queues.externalId, id: queues.id })
        .from(queues)
        .where(inArray(queues.externalId, orderedExternalIds));
      for (const queue of existingQueues) queueIds.set(queue.externalId, queue.id);
    }

    const eventRows = uniqueEvents.map((event) => {
      const queueId = event.queue_id ? queueIds.get(event.queue_id) : null;
      if (queueId === undefined) {
        throw new Error(`Queue lookup failed for event ${event.event_id}.`);
      }

      return {
        eventId: event.event_id,
        type: event.type,
        occurredAt: event.ts,
        queueId,
        agentId: event.agent_id ?? null,
        payload: event,
      };
    });

    const insertedEvents = await tx
      .insert(events)
      .values(eventRows)
      .onConflictDoNothing({ target: events.eventId })
      .returning({ eventId: events.eventId });

    return { queuesCreated, eventsInserted: insertedEvents.length };
  });
}

export async function backfillEvents(db: DatabaseType, filePath: string) {
  const file = await open(filePath);
  let lineNumber = 0;
  let eventsRead = 0;
  const totals = { queuesCreated: 0, eventsInserted: 0 };
  const batch: FeedEventType[] = [];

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
