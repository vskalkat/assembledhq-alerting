import { sql } from "drizzle-orm";
import { boolean, check, index, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { EventConditionType } from "@/lib/types/event-match";
import type { KnownEventType } from "@/lib/types/events";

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
    agentId: text("agent_id"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  },
  (table) => [
    index("events_occurred_at_event_id_idx").on(table.occurredAt, table.eventId),
    index("events_type_occurred_at_event_id_idx").on(table.type, table.occurredAt, table.eventId),
  ],
);

export const eventQueues = pgTable(
  "event_queues",
  {
    eventId: text("event_id").notNull().references(() => events.eventId, { onDelete: "cascade" }),
    queueId: uuid("queue_id").notNull().references(() => queues.id),
  },
  (table) => [
    primaryKey({ columns: [table.eventId, table.queueId] }),
    index("event_queues_queue_id_event_id_idx").on(table.queueId, table.eventId),
  ],
);

export const rules = pgTable("rules", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  enabled: boolean("enabled").default(true).notNull(),
  eventType: text("event_type").$type<KnownEventType>().notNull(),
  conditions: jsonb("conditions").$type<EventConditionType[]>().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const ruleQueues = pgTable(
  "rule_queues",
  {
    ruleId: uuid("rule_id").notNull().references(() => rules.id, { onDelete: "cascade" }),
    queueId: uuid("queue_id").notNull().references(() => queues.id),
  },
  (table) => [
    primaryKey({ columns: [table.ruleId, table.queueId] }),
    index("rule_queues_queue_id_rule_id_idx").on(table.queueId, table.ruleId),
  ],
);

export const incidents = pgTable("incidents", {
  id: uuid("id").defaultRandom().primaryKey(),
  ruleId: uuid("rule_id").notNull().references(() => rules.id),
  queueId: uuid("queue_id").references(() => queues.id),
  agentId: text("agent_id"),
  openedEventId: text("opened_event_id").notNull().references(() => events.eventId),
  latestMatchEventId: text("latest_match_event_id").notNull().references(() => events.eventId),
  closedEventId: text("closed_event_id").references(() => events.eventId),
  closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
}, (table) => [
  check("incidents_one_subject", sql`(${table.queueId} is null) <> (${table.agentId} is null)`),
  check("incidents_recovery_is_closed", sql`${table.closedEventId} is null or ${table.closedAt} is not null`),
  uniqueIndex("incidents_open_queue_idx").on(table.ruleId, table.queueId)
    .where(sql`${table.closedAt} is null and ${table.queueId} is not null`),
  uniqueIndex("incidents_open_agent_idx").on(table.ruleId, table.agentId)
    .where(sql`${table.closedAt} is null and ${table.agentId} is not null`),
]);

export const notifications = pgTable("notifications", {
  id: uuid("id").defaultRandom().primaryKey(),
  incidentId: uuid("incident_id").notNull().unique().references(() => incidents.id),
  title: text("title").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
