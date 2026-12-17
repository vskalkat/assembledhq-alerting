import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, test } from "vitest";
import { eventLogFiltersSchema, type EventLogFiltersType } from "@/api/events/event-log-contract";
import { EVENT_OPERATORS } from "@/lib/types/event-conditions";
import { EVENT_TYPES } from "@/lib/types/events";
import { eventQueues, events, queues } from "@/server/db/schema";
import { decodeEventCursor, listEventPage } from "@/server/events/event-log";

test("filters by queue membership, event type, time, and payload before paginating", async () => {
  const client = new PGlite();
  try {
    const db = drizzle(client);
    await migrate(db, { migrationsFolder: "drizzle" });

    const [billing, vip, tier2] = await db.insert(queues).values([
      { externalId: "billing", name: "Billing" },
      { externalId: "vip", name: "VIP" },
      { externalId: "tier_2", name: "Tier 2" },
    ]).returning({ id: queues.id });
    const start = "2026-05-26T09:00:00.000Z";
    const end = "2026-05-26T10:00:00.000Z";
    const timestamp = "2026-05-26T09:30:00.123456Z";
    const matchingIds = Array.from({ length: 26 }, (_, index) =>
      `check-${String(index + 1).padStart(2, "0")}`,
    );
    const adherence = { type: EVENT_TYPES.ADHERENCE_CHECK, agentId: "a_19", payload: { in_violation: true } };

    await db.insert(events).values([
      ...matchingIds.map((eventId) => ({ ...adherence, eventId, occurredAt: timestamp })),
      { ...adherence, eventId: "at-start", occurredAt: start },
      { ...adherence, eventId: "at-end", occurredAt: end },
      { ...adherence, eventId: "before-start", occurredAt: "2026-05-26T08:59:59.999999Z" },
      { ...adherence, eventId: "wrong-queue", occurredAt: timestamp },
      { ...adherence, eventId: "unassigned", occurredAt: timestamp },
      { ...adherence, eventId: "wrong-type", occurredAt: timestamp, type: EVENT_TYPES.AGENT_STATE_CHANGE },
      { ...adherence, eventId: "in-adherence", occurredAt: timestamp, payload: { in_violation: false } },
    ]);
    await db.insert(eventQueues).values([
      ...matchingIds.slice(0, -1).map((eventId) => ({ eventId, queueId: billing.id })),
      { eventId: "check-25", queueId: vip.id },
      { eventId: "check-26", queueId: vip.id },
      { eventId: "at-start", queueId: billing.id },
      { eventId: "at-end", queueId: billing.id },
      { eventId: "before-start", queueId: billing.id },
      { eventId: "wrong-queue", queueId: tier2.id },
      { eventId: "wrong-type", queueId: billing.id },
      { eventId: "in-adherence", queueId: billing.id },
    ]);

    const filters: EventLogFiltersType = {
      start,
      end,
      eventType: EVENT_TYPES.ADHERENCE_CHECK,
      queueIds: [billing.id, vip.id],
      conditions: [{ field: "in_violation", operator: EVENT_OPERATORS.EQ, operand: { kind: "value", value: true } }],
    };
    const firstPage = await listEventPage(db, undefined, filters);
    expect(firstPage.events).toHaveLength(25);
    const cursor = firstPage.nextCursor ? decodeEventCursor(firstPage.nextCursor) : null;
    expect(cursor).toEqual({ occurredAt: timestamp, eventId: "check-02" });

    const secondPage = await listEventPage(db, cursor ?? undefined, filters);
    expect([...firstPage.events, ...secondPage.events].map(({ eventId }) => eventId)).toEqual(
      [...matchingIds.toReversed(), "at-start"],
    );
    expect(secondPage.nextCursor).toBeNull();
  } finally {
    await client.close();
  }
});

test("compares numbers against a threshold and a same-unit field", async () => {
  const client = new PGlite();
  try {
    const db = drizzle(client);
    await migrate(db, { migrationsFolder: "drizzle" });
    const snapshot = {
      type: EVENT_TYPES.QUEUE_SNAPSHOT,
      occurredAt: "2026-05-26T09:30:00.000Z",
    };
    const rows = [
      { eventId: "breach", payload: { longest_wait_sec: 130, sla_target_sec: 120, tickets_waiting: 21 } },
      { eventId: "at-sla", payload: { longest_wait_sec: 120, sla_target_sec: 120, tickets_waiting: 21 } },
      { eventId: "low-backlog", payload: { longest_wait_sec: 130, sla_target_sec: 120, tickets_waiting: 9 } },
      { eventId: "other-sla", payload: { longest_wait_sec: 130, sla_target_sec: 300, tickets_waiting: 21 } },
      { eventId: "missing-target", payload: { longest_wait_sec: 130, tickets_waiting: 21 } },
      { eventId: "null-wait", payload: { longest_wait_sec: null, sla_target_sec: 120, tickets_waiting: 21 } },
      { eventId: "wrong-type", payload: { longest_wait_sec: "130", sla_target_sec: 120, tickets_waiting: 21 } },
    ];
    await db.insert(events).values(rows.map((row) => ({ ...snapshot, ...row })));
    const filters = eventLogFiltersSchema.parse({
      eventType: snapshot.type,
      conditions: [
        { field: "longest_wait_sec", operator: EVENT_OPERATORS.GT, operand: { kind: "field", field: "sla_target_sec" } },
        { field: "tickets_waiting", operator: EVENT_OPERATORS.GT, operand: { kind: "value", value: 20 } },
      ],
    });

    const result = await listEventPage(db, undefined, filters);
    expect(result.events.map(({ eventId }) => eventId)).toEqual(["breach"]);
  } finally {
    await client.close();
  }
});

test("rejects conditions with unknown fields, incompatible operands, or unsupported operators", () => {
  const numberComparison = {
    field: "longest_wait_sec",
    operator: EVENT_OPERATORS.GT,
    operand: { kind: "value", value: 120 },
  };
  const invalid = [
    { ...numberComparison, field: "unknown_field" },
    { ...numberComparison, operand: { kind: "field", field: "tickets_waiting" } },
    { ...numberComparison, operand: { kind: "value", value: "120" } },
  ];
  for (const condition of invalid) {
    expect(eventLogFiltersSchema.safeParse({
      eventType: EVENT_TYPES.QUEUE_SNAPSHOT,
      conditions: [condition],
    }).success).toBe(false);
  }
  expect(eventLogFiltersSchema.safeParse({ conditions: [numberComparison] }).success).toBe(false);
  expect(eventLogFiltersSchema.safeParse({
    eventType: EVENT_TYPES.ADHERENCE_CHECK,
    conditions: [{ field: "in_violation", operator: EVENT_OPERATORS.GT, operand: { kind: "value", value: true } }],
  }).success).toBe(false);
});
