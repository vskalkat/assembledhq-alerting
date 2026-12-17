import { and, asc, count, eq, inArray, isNull, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type { RuleInputType, RuleListItemType, RuleType } from "@/api/rules/rule-contract";
import { incidents, queues, ruleQueues, rules } from "@/server/db/schema";

type RuleStoreType = Pick<PgDatabase<PgQueryResultHKT>, "select" | "transaction">;

const ruleFields = {
  id: rules.id,
  name: rules.name,
  enabled: rules.enabled,
  eventType: rules.eventType,
  conditions: rules.conditions,
};

export class UnknownRuleQueuesError extends Error {}

async function getRuleQueueIds(db: Pick<RuleStoreType, "select">, ruleId: string) {
  const links = await db.select({ queueId: ruleQueues.queueId }).from(ruleQueues)
    .where(eq(ruleQueues.ruleId, ruleId)).orderBy(asc(ruleQueues.queueId));
  return links.map(({ queueId }) => queueId);
}

export async function listRules(db: RuleStoreType): Promise<RuleListItemType[]> {
  const incidentCounts = db
    .select({ ruleId: incidents.ruleId, total: count().as("total") })
    .from(incidents)
    .groupBy(incidents.ruleId)
    .as("incident_counts");

  return db
    .select({
      ...ruleFields,
      incidentCount: sql<number>`coalesce(${incidentCounts.total}, 0)`.mapWith(Number),
      queueIds: sql<string[]>`coalesce(
        array_agg(${ruleQueues.queueId} order by ${ruleQueues.queueId})
          filter (where ${ruleQueues.queueId} is not null),
        '{}'::uuid[]
      )`,
    })
    .from(rules)
    .leftJoin(ruleQueues, eq(ruleQueues.ruleId, rules.id))
    .leftJoin(incidentCounts, eq(incidentCounts.ruleId, rules.id))
    .groupBy(rules.id, incidentCounts.total)
    .orderBy(asc(rules.name), asc(rules.id));
}

export async function saveRule(
  db: RuleStoreType,
  { queueIds, ...fields }: RuleInputType,
  id?: string,
): Promise<RuleType | null> {
  return db.transaction(async (tx) => {
    if (id) {
      const [previous] = await tx.select({
        matchChanged: sql<boolean>`
          ${rules.eventType} <> ${fields.eventType}
          or ${rules.conditions} <> ${JSON.stringify(fields.conditions)}::jsonb
          or (${rules.enabled} and not ${fields.enabled}::boolean)
        `,
      }).from(rules).where(eq(rules.id, id)).for("update");
      if (!previous) return null;

      const scopeChanged = (await getRuleQueueIds(tx, id)).join() !== queueIds.join();
      if (previous.matchChanged || scopeChanged) {
        await tx.update(incidents).set({ closedAt: sql`now()` })
          .where(and(eq(incidents.ruleId, id), isNull(incidents.closedAt)));
      }
    }

    const [rule] = id
      ? await tx.update(rules).set({ ...fields, updatedAt: sql`now()` })
          .where(eq(rules.id, id)).returning(ruleFields)
      : await tx.insert(rules).values(fields).returning(ruleFields);
    if (!rule) return null;

    if (queueIds.length) {
      const available = await tx.select({ id: queues.id }).from(queues)
        .where(inArray(queues.id, queueIds)).for("key share");
      if (available.length !== queueIds.length) throw new UnknownRuleQueuesError("Select existing queues.");
    }
    if (id) await tx.delete(ruleQueues).where(eq(ruleQueues.ruleId, rule.id));
    if (queueIds.length) {
      await tx.insert(ruleQueues).values(queueIds.map((queueId) => ({ ruleId: rule.id, queueId })));
    }
    return { ...rule, queueIds };
  });
}
