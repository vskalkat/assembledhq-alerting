import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { deliverAlert, type AlertToDeliverType } from "@/server/delivery/deliver-alert";
import { evaluateEvent } from "@/server/rules/evaluate-event";
import type { FeedEventType } from "./feed-event";
import { storeFeedEvents } from "./store-feed-events";

export async function ingestEvent(
  db: Pick<PgDatabase<PgQueryResultHKT>, "transaction">,
  event: FeedEventType,
  deliver: (alert: AlertToDeliverType) => void | Promise<void> = deliverAlert,
) {
  const result = await db.transaction(async (tx) => {
    const { eventsInserted } = await storeFeedEvents(tx, [event]);
    if (!eventsInserted) return null;

    return evaluateEvent(tx, event.payload);
  });

  for (const alert of result?.opened ?? []) {
    await deliver(alert);
  }
  return result;
}
