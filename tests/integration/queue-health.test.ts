import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, test } from "vitest";
import { EVENT_TYPES } from "@/lib/types/events";
import { eventQueues, events, queues } from "@/server/db/schema";
import { getQueueHistory, listQueueSummaries } from "@/server/queue-health/queue-health";

test("uses one latest snapshot per queue and retains peaks and the latest forecast in the chart range", async () => {
  const client = new PGlite();
  try {
    const db = drizzle(client);
    await migrate(db, { migrationsFolder: "drizzle" });
    const [billing, vip] = await db.insert(queues).values([
      { externalId: "billing", name: "Billing" },
      { externalId: "vip", name: "VIP" },
    ]).returning();
    const payload = { longest_wait_sec: 130, sla_target_sec: 120, tickets_waiting: 8 };
    const rows = [
      { eventId: "before", occurredAt: "2026-05-26T08:59:59Z", payload },
      { eventId: "start", occurredAt: "2026-05-26T09:00:00Z", payload },
      { eventId: "peak", occurredAt: "2026-05-26T09:00:02Z", payload: { ...payload, longest_wait_sec: 150 } },
      { eventId: "latest-in-range", occurredAt: "2026-05-26T09:00:04Z", payload: { longest_wait_sec: 90, sla_target_sec: 120, volume_forecast_next_15m: 0 } },
      { eventId: "at-end", occurredAt: "2026-05-26T10:30:00Z", payload: { longest_wait_sec: 10, sla_target_sec: 120, tickets_waiting: 0 } },
      { eventId: "vip-adherence", occurredAt: "2026-05-26T09:01:00Z", payload: {} },
    ];
    await db.insert(events).values(rows.map((row) => ({
      ...row,
      type: row.eventId === "vip-adherence" ? EVENT_TYPES.ADHERENCE_CHECK : EVENT_TYPES.QUEUE_SNAPSHOT,
    })));
    await db.insert(eventQueues).values(rows.map(({ eventId }) => ({
      eventId,
      queueId: eventId === "vip-adherence" ? vip.id : billing.id,
    })));

    expect(await listQueueSummaries(db)).toMatchObject([
      { id: billing.id, snapshot: { occurredAt: "2026-05-26T10:30:00.000Z", longestWaitSec: 10, ticketsWaiting: 0 } },
      { id: vip.id, snapshot: null },
    ]);
    const wide = await getQueueHistory(db, billing.id, { start: "2026-05-26T09:00:00Z", end: "2026-05-26T10:30:00Z" });
    if (wide.kind !== "snapshots") throw new Error("Expected snapshot history.");
    expect(wide.sla.sampled).toBe(true);
    expect(wide.sla.snapshots.map(({ longestWaitSec }) => longestWaitSec)).toEqual([150, 90]);
    expect(wide.staffing.sampled).toBe(false);
    expect(wide.staffing.snapshots).toMatchObject([
      { occurredAt: "2026-05-26T09:00:00.000Z", volumeForecastNext15m: null },
      { occurredAt: "2026-05-26T09:00:02.000Z", volumeForecastNext15m: null },
      { occurredAt: "2026-05-26T09:00:04.000Z", volumeForecastNext15m: 0 },
    ]);
    const zoomed = await getQueueHistory(db, billing.id, { start: "2026-05-26T09:00:00Z", end: "2026-05-26T09:00:04Z" });
    if (zoomed.kind !== "snapshots") throw new Error("Expected snapshot history.");
    expect(zoomed.sla.sampled).toBe(false);
    expect(zoomed.sla.snapshots.map(({ occurredAt }) => occurredAt)).toEqual([
      "2026-05-26T09:00:00.000Z",
      "2026-05-26T09:00:02.000Z",
    ]);
    const empty = await getQueueHistory(db, vip.id, { start: "2026-05-26T09:00:00Z", end: "2026-05-26T10:30:00Z" });
    if (empty.kind !== "snapshots") throw new Error("Expected snapshot history.");
    expect(empty.sla.snapshots).toEqual([]);
    expect(empty.staffing.snapshots).toEqual([]);
  } finally {
    await client.close();
  }
});

test("keeps staffing and volume extremes at their recorded times in a dense range", async () => {
  const client = new PGlite();
  try {
    const db = drizzle(client);
    await migrate(db, { migrationsFolder: "drizzle" });
    const [queue] = await db.insert(queues).values({ externalId: "billing", name: "Billing" }).returning();
    const start = "2026-05-26T09:00:00.000Z";
    const end = "2026-05-26T15:00:00.000Z";
    const observations = [
      { volume_last_15m: 65 },
      { longest_wait_sec: 180 },
      { agents_available: 0 },
      { tickets_waiting: 22 },
    ];
    const rows = Array.from({ length: 720 }, (_, index) => ({
      eventId: `snapshot-${index}`,
      type: EVENT_TYPES.QUEUE_SNAPSHOT,
      occurredAt: new Date(Date.parse(start) + index * 30_000).toISOString(),
      payload: {
        longest_wait_sec: 70,
        sla_target_sec: 120,
        tickets_waiting: 6,
        agents_available: 4,
        volume_last_15m: 18,
        volume_forecast_next_15m: 20,
        ...observations[index - 1],
      },
    }));
    await db.insert(events).values(rows);
    await db.insert(eventQueues).values(rows.map(({ eventId }) => ({ eventId, queueId: queue.id })));

    const result = await getQueueHistory(db, queue.id, { start, end });
    if (result.kind !== "snapshots") throw new Error("Expected snapshot history.");
    expect(result).toMatchObject({ start, end, staffing: { sampled: true }, sla: { sampled: true } });
    expect(result.sla.snapshots.find(({ longestWaitSec }) => longestWaitSec === 180)).toMatchObject({
      occurredAt: "2026-05-26T09:01:00.000Z",
      longestWaitSec: 180,
    });
    expect(result.staffing.snapshots).toEqual(expect.arrayContaining([
      expect.objectContaining({ occurredAt: "2026-05-26T09:00:30.000Z", volumeLast15m: 65, agentsAvailable: 4 }),
      expect.objectContaining({ occurredAt: "2026-05-26T09:01:30.000Z", agentsAvailable: 0, volumeLast15m: 18 }),
      expect.objectContaining({ occurredAt: "2026-05-26T09:02:00.000Z", ticketsWaiting: 22 }),
    ]));
    expect(result.staffing.snapshots.length).toBeLessThanOrEqual(600);
    expect(result.staffing.snapshots[0].occurredAt).toBe(start);
    expect(result.staffing.snapshots.at(-1)).toMatchObject({
      occurredAt: rows.at(-1)?.occurredAt,
      volumeForecastNext15m: 20,
    });
  } finally {
    await client.close();
  }
});

test("rolls up longer ranges in UTC with staffing averages, extrema, and snapshot-level SLA breaches", async () => {
  const client = new PGlite();
  try {
    const db = drizzle(client);
    await migrate(db, { migrationsFolder: "drizzle" });
    const [queue, otherQueue] = await db.insert(queues).values([
      { externalId: "billing", name: "Billing" },
      { externalId: "vip", name: "VIP" },
    ]).returning();
    const rows = [
      { eventId: "before-start", occurredAt: "2026-05-26T09:14:59Z", payload: { agents_available: 100 } },
      { eventId: "breach", occurredAt: "2026-05-26T09:15:00Z", payload: { agents_available: 4, longest_wait_sec: 100, sla_target_sec: 80, volume_last_15m: 10, tickets_waiting: 3 } },
      { eventId: "peak-wait", occurredAt: "2026-05-26T09:30:00Z", payload: { agents_available: 6, longest_wait_sec: 140, sla_target_sec: 180, volume_last_15m: 20, tickets_waiting: 6 } },
      { eventId: "peak-staffing", occurredAt: "2026-05-26T09:55:00Z", payload: { agents_available: 8, longest_wait_sec: 110, sla_target_sec: 120, volume_last_15m: 30, tickets_waiting: 9 } },
      { eventId: "invalid-data", occurredAt: "2026-05-26T09:56:00Z", payload: { agents_available: "missing", volume_last_15m: -1 } },
      { eventId: "zero-staffing", occurredAt: "2026-05-26T11:10:30Z", payload: { agents_available: 0, volume_last_15m: 7, volume_forecast_next_15m: 0 } },
      { eventId: "at-end", occurredAt: "2026-05-26T18:00:00Z", payload: { agents_available: 99, volume_forecast_next_15m: 99 } },
      { eventId: "vip", occurredAt: "2026-05-26T09:31:00Z", payload: { agents_available: 100 } },
    ];
    await db.insert(events).values(rows.map((row) => ({ ...row, type: EVENT_TYPES.QUEUE_SNAPSHOT })));
    await db.insert(eventQueues).values(rows.map(({ eventId }) => ({
      eventId,
      queueId: eventId === "vip" ? otherQueue.id : queue.id,
    })));

    const start = "2026-05-26T09:15:00.000Z";
    const hourly = await getQueueHistory(db, queue.id, { start, end: "2026-05-26T18:00:00.000Z" });
    expect(hourly).toMatchObject({
      kind: "rollups",
      interval: "hour",
      buckets: [
        {
          start, end: "2026-05-26T10:00:00.000Z",
          averageAgentsAvailable: 6, minAgentsAvailable: 4, maxAgentsAvailable: 8,
          averageTicketsWaiting: 6, averageVolumeLast15m: 20,
          peakWaitSec: 140, slaTargetAtPeakSec: 180, breached: true,
        },
        {
          start: "2026-05-26T11:00:00.000Z", end: "2026-05-26T12:00:00.000Z",
          averageAgentsAvailable: 0, minAgentsAvailable: 0, maxAgentsAvailable: 0, breached: null,
        },
      ],
      latestSnapshot: { occurredAt: "2026-05-26T11:10:30.000Z", volumeLast15m: 7, volumeForecastNext15m: 0 },
    });
    const daily = await getQueueHistory(db, queue.id, { start, end: "2026-06-15T12:00:00.000Z" });
    expect(daily).toMatchObject({
      kind: "rollups",
      interval: "day",
      buckets: [{ start, end: "2026-05-27T00:00:00.000Z", minAgentsAvailable: 0, maxAgentsAvailable: 99 }],
    });
  } finally {
    await client.close();
  }
});
