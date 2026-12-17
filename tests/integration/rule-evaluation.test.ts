import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, test, vi } from "vitest";
import { ruleInputSchema } from "@/api/rules/rule-contract";
import { EVENT_OPERATORS } from "@/lib/types/event-conditions";
import { EVENT_TYPES } from "@/lib/types/events";
import { eventQueues, events, incidents, notifications, queues } from "@/server/db/schema";
import type { AlertToDeliverType } from "@/server/delivery/deliver-alert";
import { parseFeedEventJson, type FeedEventType } from "@/server/events/feed-event";
import { ingestEvent } from "@/server/events/ingest-event";
import { storeFeedEvents } from "@/server/events/store-feed-events";
import { listAlerts } from "@/server/inbox/list-alerts";
import { listRules, saveRule } from "@/server/rules/rules";

function feedEvent(payload: Record<string, unknown>) {
  return parseFeedEventJson(JSON.stringify(payload), "test event");
}

function snapshot(id: string, time: string, wait: number, queueId = "billing") {
  return feedEvent({
    event_id: id,
    type: EVENT_TYPES.QUEUE_SNAPSHOT,
    ts: `2026-05-26T${time}Z`,
    queue_id: queueId,
    longest_wait_sec: wait,
    sla_target_sec: 120,
  });
}

const slaRule = {
  name: "Billing SLA",
  enabled: true,
  eventType: EVENT_TYPES.QUEUE_SNAPSHOT,
  conditions: [{
    field: "longest_wait_sec",
    operator: EVENT_OPERATORS.GT,
    operand: { kind: "field", field: "sla_target_sec" },
  }],
};

test("ingests Billing snapshots, creating one alert per breach and skipping duplicate IDs", async () => {
  const client = new PGlite();
  try {
    const db = drizzle(client);
    await migrate(db, { migrationsFolder: "drizzle" });
    const ruleQueues = await db.insert(queues).values([
      { externalId: "billing", name: "Billing" },
      { externalId: "tier_2", name: "Tier 2" },
    ]).returning({ id: queues.id });
    const rule = await saveRule(db, ruleInputSchema.parse({ ...slaRule, queueIds: ruleQueues.map(({ id }) => id) }));
    if (!rule) throw new Error("Expected a saved rule.");

    const deliver = vi.fn(async ({ incidentId, title }: AlertToDeliverType) => {
      const saved = await db.select({ title: notifications.title }).from(notifications)
        .where(eq(notifications.incidentId, incidentId));
      expect(saved).toEqual([{ title }]);
    });
    const ingest = (event: FeedEventType) => ingestEvent(db, event, deliver);

    await db.transaction((tx) => storeFeedEvents(tx, [snapshot("historical", "09:00:00", 200)]));
    expect(await listAlerts(db)).toEqual([]);

    const breach = snapshot("breach", "09:30:00", 130);
    const first = await ingest(breach);
    expect(first).toMatchObject({ evaluated: 1, opened: [{ title: "Billing SLA · Billing" }], recovered: 0 });
    expect(await ingest(snapshot("breach", "09:30:00", 130, "duplicate-only-queue"))).toBeNull();
    expect((await db.select().from(queues)).map(({ externalId }) => externalId).sort()).toEqual(["billing", "tier_2"]);

    expect(await ingest(snapshot("ongoing", "09:36:00", 180))).toMatchObject({
      evaluated: 1, opened: [], recovered: 0,
    });
    const unknown = feedEvent({ ...snapshot("unknown", "09:40:00", 50).payload, sla_target_sec: null });
    expect(await ingest(unknown)).toMatchObject({ evaluated: 1, opened: [], recovered: 0 });
    expect(await ingest(snapshot("late", "09:31:00", 60))).toMatchObject({
      evaluated: 0, opened: [], olderObservation: true,
    });
    expect(await ingest(snapshot("other-queue", "09:41:00", 300, "vip"))).toMatchObject({
      evaluated: 0, opened: [],
    });

    expect(await db.select().from(incidents)).toMatchObject([
      { openedEventId: "breach", latestMatchEventId: "ongoing", closedAt: null },
    ]);
    expect(await listRules(db)).toEqual([{ ...rule, incidentCount: 1 }]);
    expect(await ingest(snapshot("recovery", "10:15:00", 120))).toMatchObject({
      evaluated: 1, opened: [], recovered: 1,
    });
    expect(deliver.mock.calls.map(([alert]) => alert)).toEqual(first?.opened);
    const second = await ingest(snapshot("second-breach", "10:16:00", 150));
    expect(second).toMatchObject({
      evaluated: 1, opened: [{ title: "Billing SLA · Billing" }], recovered: 0,
    });
    expect(await listAlerts(db)).toMatchObject([
      { eventId: "second-breach", closedAt: null },
      { eventId: "breach", closedEventId: "recovery", closedAt: "2026-05-26T10:15:00.000Z" },
    ]);
    expect(await db.select().from(notifications)).toHaveLength(2);
    expect(await listRules(db)).toEqual([{ ...rule, incidentCount: 2 }]);

    await saveRule(db, { ...rule, enabled: false }, rule.id);
    expect(await ingest(snapshot("disabled", "10:17:00", 140))).toMatchObject({
      evaluated: 0, opened: [],
    });
    expect((await listAlerts(db))[0]).toMatchObject({ eventId: "second-breach", closedEventId: null });
    expect((await listAlerts(db))[0].closedAt).not.toBeNull();
    expect(deliver).toHaveBeenCalledTimes(2);
    expect(deliver.mock.lastCall?.[0]).toEqual(second?.opened[0]);
  } finally {
    await client.close();
  }
});

test("checks every applicable rule once for an agent in multiple queues", async () => {
  const client = new PGlite();
  try {
    const db = drizzle(client);
    await migrate(db, { migrationsFolder: "drizzle" });
    const [billing, vip, tier2] = await db.insert(queues).values([
      { externalId: "billing", name: "Billing" },
      { externalId: "vip", name: "VIP" },
      { externalId: "tier_2", name: "Tier 2" },
    ]).returning({ id: queues.id });
    const input = {
      enabled: true,
      eventType: EVENT_TYPES.ADHERENCE_CHECK,
      conditions: [{ field: "in_violation", operator: EVENT_OPERATORS.EQ, operand: { kind: "value", value: true } }],
    };
    await saveRule(db, ruleInputSchema.parse({ ...input, name: "Selected queues", queueIds: [billing.id, vip.id] }));
    await saveRule(db, ruleInputSchema.parse({ ...input, name: "All queues", queueIds: [] }));
    await saveRule(db, ruleInputSchema.parse({ ...input, name: "Tier 2 only", queueIds: [tier2.id] }));
    await saveRule(db, ruleInputSchema.parse({ ...input, name: "Disabled", queueIds: [], enabled: false }));
    await saveRule(db, ruleInputSchema.parse({ ...slaRule, queueIds: [] }));

    const event = feedEvent({
      event_id: "check",
      ts: "2026-05-26T09:00:00Z",
      type: EVENT_TYPES.ADHERENCE_CHECK,
      agent_id: "a_19",
      queue_ids: ["billing", "vip", "billing"],
      in_violation: true,
    });
    const deliver = vi.fn();
    const result = await ingestEvent(db, event, deliver);
    expect(result).toMatchObject({ evaluated: 2, recovered: 0 });
    expect(result?.opened.map(({ title }) => title).sort()).toEqual([
      "All queues · Agent a_19",
      "Selected queues · Agent a_19",
    ]);
    expect(deliver).toHaveBeenCalledTimes(2);
    expect(await db.select().from(eventQueues)).toHaveLength(2);
    expect(await db.select().from(incidents)).toMatchObject([
      { queueId: null, agentId: "a_19" },
      { queueId: null, agentId: "a_19" },
    ]);
  } finally {
    await client.close();
  }
});

test("rolls back the event and queue links if alert creation fails", async () => {
  const client = new PGlite();
  try {
    const db = drizzle(client);
    await migrate(db, { migrationsFolder: "drizzle" });
    await saveRule(db, ruleInputSchema.parse({ ...slaRule, queueIds: [] }));
    await client.exec("alter table notifications add constraint reject_test_alert check (false)");

    const event = snapshot("retry-me", "09:30:00", 130);
    const deliver = vi.fn();
    await expect(ingestEvent(db, event, deliver)).rejects.toThrow();
    expect(deliver).not.toHaveBeenCalled();
    expect(await db.select().from(events)).toEqual([]);
    expect(await db.select().from(queues)).toEqual([]);
    expect(await db.select().from(eventQueues)).toEqual([]);
    expect(await db.select().from(incidents)).toEqual([]);

    await client.exec("alter table notifications drop constraint reject_test_alert");
    expect(await ingestEvent(db, event, deliver)).toMatchObject({ opened: [{ title: "Billing SLA · Billing" }] });
    expect(deliver).toHaveBeenCalledTimes(1);
  } finally {
    await client.close();
  }
});
