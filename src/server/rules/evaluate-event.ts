import { and, asc, eq, exists, gt, inArray, notExists, or, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { EVENT_TYPES } from "@/lib/types/events";
import { eventQueues, events, queues, ruleQueues, rules } from "@/server/db/schema";
import type { AlertToDeliverType } from "@/server/delivery/deliver-alert";
import { eventConditionPredicate } from "@/server/events/condition-predicate";
import type { FeedEventType } from "@/server/events/feed-event";
import { eventQueueScopePredicate } from "@/server/events/queue-scope-predicate";
import { applyObservation, type IncidentSubjectType } from "./apply-observation";

const eventTypes = Object.values(EVENT_TYPES);

type EvaluationType = {
  evaluated: number;
  opened: AlertToDeliverType[];
  recovered: number;
  olderObservation: boolean;
};

export async function evaluateEvent(
  tx: Pick<PgDatabase<PgQueryResultHKT>, "select" | "insert" | "update">,
  event: FeedEventType["payload"],
): Promise<EvaluationType> {
  const { event_id: eventId, type, ts: occurredAt, agent_id: agentId } = event;
  const result: EvaluationType = { evaluated: 0, opened: [], recovered: 0, olderObservation: false };
  const eventType = eventTypes.find((knownType) => knownType === type);
  if (!eventType) return result;

  const linkedQueues = await tx.select({ id: queues.id, name: queues.name }).from(eventQueues)
    .innerJoin(queues, eq(queues.id, eventQueues.queueId)).where(eq(eventQueues.eventId, eventId));

  // Track snapshot incidents per queue and agent-event incidents per agent.
  let subject: IncidentSubjectType;
  if (eventType === EVENT_TYPES.QUEUE_SNAPSHOT) {
    const [queue] = linkedQueues;
    if (!queue) return result;
    subject = { kind: "queue", id: queue.id, label: queue.name };
  } else if (agentId) {
    subject = { kind: "agent", id: agentId, label: `Agent ${agentId}` };
  } else {
    return result;
  }

  // A rule with zero queue links covers all queues. Otherwise, one shared queue is enough.
  const queueIds = linkedQueues.map(({ id }) => id);
  const ruleScope = eq(ruleQueues.ruleId, rules.id);
  const allQueues = notExists(tx.select({ id: ruleQueues.ruleId }).from(ruleQueues).where(ruleScope));
  const scopedQueues = queueIds.length ? exists(tx.select({ id: ruleQueues.ruleId }).from(ruleQueues)
    .where(and(ruleScope, inArray(ruleQueues.queueId, queueIds)))) : undefined;
  const eligible = and(rules.enabled, eq(rules.eventType, eventType), or(allQueues, scopedQueues));

  // Lock candidate rules in ID order so evaluations and edits run one at a time per rule.
  const candidates = await tx.select({ id: rules.id }).from(rules)
    .where(eligible).orderBy(asc(rules.id)).for("update");
  if (!candidates.length) return result;

  // Recheck scope after locking in case someone edited the rule while we waited.
  const applicable = await tx.select().from(rules)
    .where(and(inArray(rules.id, candidates.map(({ id }) => id)), eligible));
  if (!applicable.length) return result;

  // Look for any newer event of this type for the same queue or agent.
  const [newer] = await tx.select({ eventId: events.eventId }).from(events).where(and(
    eq(events.type, eventType),
    gt(events.occurredAt, occurredAt),
    subject.kind === "queue" ? eventQueueScopePredicate(tx, [subject.id]) : eq(events.agentId, subject.id),
  )).limit(1);
  if (newer) return { ...result, olderObservation: true };

  for (const rule of applicable) {
    // Use the Events log comparisons. An empty condition list matches every event in scope.
    const comparisons = and(...rule.conditions.map((condition) => eventConditionPredicate(eventType, condition)));
    const [observation] = await tx.select({
      matches: sql<boolean | null>`(${comparisons ?? sql`true`})`,
    }).from(events).where(eq(events.eventId, eventId));
    result.evaluated++;
    // Skip this rule when missing or invalid values make the comparison inconclusive.
    if (observation.matches === null) continue;

    // Open, update, or close the incident for this rule and subject.
    const { alert, recovered } = await applyObservation(tx, rule, subject, {
      eventId,
      occurredAt,
      matches: observation.matches,
    });
    if (alert) result.opened.push(alert);
    if (recovered) result.recovered++;
  }

  return result;
}
