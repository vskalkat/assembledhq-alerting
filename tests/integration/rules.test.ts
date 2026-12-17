import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, test } from "vitest";
import { ruleInputSchema } from "@/api/rules/rule-contract";
import { EVENT_OPERATORS } from "@/lib/types/event-conditions";
import { EVENT_TYPES } from "@/lib/types/events";
import { queues } from "@/server/db/schema";
import { listRules, saveRule, UnknownRuleQueuesError } from "@/server/rules/rules";

test("creates and edits a rule and rolls back changes for an unknown queue", async () => {
  const client = new PGlite();
  try {
    const db = drizzle(client);
    await migrate(db, { migrationsFolder: "drizzle" });
    const [billing, vip] = await db.insert(queues).values([
      { externalId: "billing", name: "Billing" },
      { externalId: "vip", name: "VIP" },
    ]).returning({ id: queues.id });

    const input = ruleInputSchema.parse({
      name: " Billing SLA ",
      enabled: true,
      eventType: EVENT_TYPES.QUEUE_SNAPSHOT,
      queueIds: [billing.id, vip.id, billing.id],
      conditions: [{
        field: "longest_wait_sec",
        operator: EVENT_OPERATORS.GT,
        operand: { kind: "field", field: "sla_target_sec" },
      }],
    });

    const created = await saveRule(db, input);
    if (!created) throw new Error("Expected the created rule.");
    expect(created.name).toBe("Billing SLA");
    expect(created.queueIds).toEqual([billing.id, vip.id].sort());
    expect(await listRules(db)).toEqual([{ ...created, incidentCount: 0 }]);

    const updated = await saveRule(db, { ...input, name: "VIP SLA", enabled: false, queueIds: [vip.id] }, created.id);
    expect(updated).toEqual({ ...created, name: "VIP SLA", enabled: false, queueIds: [vip.id] });
    expect(await listRules(db)).toEqual([{ ...updated, incidentCount: 0 }]);

    await expect(saveRule(db, {
      ...input,
      queueIds: ["c5cd3420-a45c-4570-9d63-d382952fe4df"],
    }, created.id)).rejects.toThrow(UnknownRuleQueuesError);
    expect(await listRules(db)).toEqual([{ ...updated, incidentCount: 0 }]);

    const allQueues = await saveRule(db, { ...input, queueIds: [] }, created.id);
    expect(allQueues).toEqual({ ...created, queueIds: [] });
    expect(await listRules(db)).toEqual([{ ...allQueues, incidentCount: 0 }]);
  } finally {
    await client.close();
  }
});
