import { asc, eq, inArray, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type { RuleInputType, RuleType } from "@/api/rules/rule-contract";
import { queues, ruleQueues, rules } from "@/server/db/schema";

type RuleStoreType = Pick<PgDatabase<PgQueryResultHKT>, "select" | "transaction">;

const ruleFields = {
  id: rules.id,
  name: rules.name,
  enabled: rules.enabled,
  eventType: rules.eventType,
  conditions: rules.conditions,
};

export class UnknownRuleQueuesError extends Error {}

export async function listRules(db: RuleStoreType): Promise<RuleType[]> {
  return db
    .select({
      ...ruleFields,
      queueIds: sql<string[]>`coalesce(
        array_agg(${ruleQueues.queueId} order by ${ruleQueues.queueId})
          filter (where ${ruleQueues.queueId} is not null),
        '{}'::uuid[]
      )`,
    })
    .from(rules)
    .leftJoin(ruleQueues, eq(ruleQueues.ruleId, rules.id))
    .groupBy(rules.id)
    .orderBy(asc(rules.name), asc(rules.id));
}

export async function saveRule(
  db: RuleStoreType,
  { queueIds, ...fields }: RuleInputType,
  id?: string,
): Promise<RuleType | null> {
  return db.transaction(async (tx) => {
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
