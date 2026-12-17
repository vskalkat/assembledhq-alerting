import { and, eq, isNull } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { incidents, notifications } from "@/server/db/schema";

export type IncidentSubjectType =
  | { kind: "queue"; id: string; label: string }
  | { kind: "agent"; id: string; label: string };

type ObservationType = { eventId: string; occurredAt: string; matches: boolean };

export async function applyObservation(
  tx: Pick<PgDatabase<PgQueryResultHKT>, "select" | "insert" | "update">,
  rule: { id: string; name: string },
  subject: IncidentSubjectType,
  { eventId, occurredAt, matches }: ObservationType,
) {
  const [incident] = await tx.select({ id: incidents.id }).from(incidents).where(and(
    eq(incidents.ruleId, rule.id),
    eq(subject.kind === "queue" ? incidents.queueId : incidents.agentId, subject.id),
    isNull(incidents.closedAt),
  ));

  if (incident) {
    const updates = matches
      ? { latestMatchEventId: eventId }
      : { closedEventId: eventId, closedAt: occurredAt };
    await tx.update(incidents).set(updates).where(eq(incidents.id, incident.id));
    return { alert: null, recovered: !matches };
  }
  if (!matches) return { alert: null, recovered: false };

  const [created] = await tx.insert(incidents).values({
    ruleId: rule.id,
    queueId: subject.kind === "queue" ? subject.id : null,
    agentId: subject.kind === "agent" ? subject.id : null,
    openedEventId: eventId,
    latestMatchEventId: eventId,
  }).returning({ id: incidents.id });
  const alert = { incidentId: created.id, title: `${rule.name} · ${subject.label}` };
  await tx.insert(notifications).values(alert);
  return { alert, recovered: false };
}
