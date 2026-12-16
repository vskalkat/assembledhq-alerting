import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, test } from "vitest";
import { EVENT_TYPES } from "@/lib/types/events";
import { events } from "@/server/db/schema";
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
        type: EVENT_TYPES.QUEUE_SNAPSHOT,
        payload: {},
      },
      {
        eventId: "event-99",
        occurredAt: "2026-05-26T09:30:00.123455Z",
        type: EVENT_TYPES.QUEUE_SNAPSHOT,
        payload: {},
      },
    ]);

    const firstPage = await listEventPage(db);
    expect(firstPage.events).toHaveLength(25);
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
