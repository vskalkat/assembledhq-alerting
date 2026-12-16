import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const queues = pgTable("queues", {
  id: uuid("id").defaultRandom().primaryKey(),
  externalId: text("external_id").notNull().unique(),
  name: text("name").notNull(),
});

export const events = pgTable(
  "events",
  {
    eventId: text("event_id").primaryKey(),
    type: text("type").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true, mode: "string" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    queueId: uuid("queue_id").references(() => queues.id),
    agentId: text("agent_id"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  },
  (table) => [
    index("events_occurred_at_event_id_idx").on(table.occurredAt, table.eventId),
    index("events_queue_occurred_at_event_id_idx").on(table.queueId, table.occurredAt, table.eventId),
    index("events_type_occurred_at_event_id_idx").on(table.type, table.occurredAt, table.eventId),
  ],
);
