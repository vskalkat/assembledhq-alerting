import { desc, eq } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type { InboxAlertType } from "@/api/inbox/inbox-contract";
import { events, incidents, notifications } from "@/server/db/schema";

export async function listAlerts(db: Pick<PgDatabase<PgQueryResultHKT>, "select">): Promise<InboxAlertType[]> {
  const alerts = await db.select({
    id: notifications.id,
    title: notifications.title,
    eventId: events.eventId,
    eventType: events.type,
    openedAt: events.occurredAt,
    closedAt: incidents.closedAt,
    closedEventId: incidents.closedEventId,
    payload: events.payload,
  }).from(notifications)
    .innerJoin(incidents, eq(incidents.id, notifications.incidentId))
    .innerJoin(events, eq(events.eventId, incidents.openedEventId))
    .orderBy(desc(events.occurredAt), desc(notifications.createdAt), desc(notifications.id));

  return alerts.map(({ openedAt, closedAt, ...alert }) => ({
    ...alert,
    openedAt: new Date(openedAt).toISOString(),
    closedAt: closedAt ? new Date(closedAt).toISOString() : null,
  }));
}
