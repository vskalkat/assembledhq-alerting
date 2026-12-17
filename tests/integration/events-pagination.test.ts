import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, test } from "vitest";
import { EVENT_TYPES } from "@/lib/types/events";
import { eventQueues, events, queues } from "@/server/db/schema";
import { decodeEventCursor, listEventPage } from "@/server/events/event-log";

test("cursor pagination returns all events when a page boundary splits a timestamp", async () => {
  const client = new PGlite();
  try {
    const db = drizzle(client);
    await migrate(db, { migrationsFolder: "drizzle" });

    const sharedTimestamp = "2026-05-26T09:30:00.123456Z";
    const sharedIds = Array.from({ length: 26 }, (_, index) =>
      `event-${String(index + 1).padStart(2, "0")}`,
    );
    const [billing, vip] = await db.insert(queues).values([
      { externalId: "billing", name: "Billing" },
      { externalId: "vip", name: "VIP" },
    ]).returning({ id: queues.id });

    await db.insert(events).values([
      ...sharedIds.map((eventId) => ({
        eventId,
        occurredAt: sharedTimestamp,
        type: EVENT_TYPES.QUEUE_SNAPSHOT,
        payload: {},
      })),
      {
        eventId: "event-00",
        occurredAt: "2026-05-26T09:30:00.123457Z",
        type: EVENT_TYPES.AGENT_STATE_CHANGE,
        agentId: "a_19",
        payload: {},
      },
      {
        eventId: "event-99",
        occurredAt: "2026-05-26T09:30:00.123455Z",
        type: EVENT_TYPES.QUEUE_SNAPSHOT,
        payload: {},
      },
    ]);
    await db.insert(eventQueues).values([
      ...[...sharedIds, "event-99"].map((eventId) => ({ eventId, queueId: billing.id })),
      { eventId: "event-00", queueId: billing.id },
      { eventId: "event-00", queueId: vip.id },
    ]);

    const firstPage = await listEventPage(db);
    expect(firstPage.events).toHaveLength(25);
    expect(firstPage.events[0]).toMatchObject({ eventId: "event-00", agentId: "a_19", queueName: null });
    expect(firstPage.events[1]).toMatchObject({ eventId: "event-26", queueName: "Billing" });
    const cursor = firstPage.nextCursor ? decodeEventCursor(firstPage.nextCursor) : null;
    expect(cursor).toEqual({ occurredAt: sharedTimestamp, eventId: "event-03" });

    const secondPage = await listEventPage(db, cursor ?? undefined);
    expect([...firstPage.events, ...secondPage.events].map(({ eventId }) => eventId)).toEqual(
      ["event-00", ...sharedIds.toReversed(), "event-99"],
    );
    expect(secondPage.nextCursor).toBeNull();
  } finally {
    await client.close();
  }
});
