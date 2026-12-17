import { open } from "node:fs/promises";
import type { getDb } from "@/server/db";
import { parseFeedEventJson, type FeedEventType } from "@/server/events/feed-event";
import { storeFeedEvents } from "@/server/events/store-feed-events";

const batchSize = 500;

export async function backfillEvents(db: ReturnType<typeof getDb>, filePath: string) {
  const file = await open(filePath);
  let lineNumber = 0;
  let eventsRead = 0;
  const totals = { queuesCreated: 0, eventsInserted: 0 };
  const batch: FeedEventType[] = [];

  async function flushBatch() {
    const inserted = await db.transaction((tx) => storeFeedEvents(tx, batch));
    totals.queuesCreated += inserted.queuesCreated;
    totals.eventsInserted += inserted.eventsInserted;
    batch.length = 0;
  }

  try {
    for await (const line of file.readLines({ encoding: "utf8", autoClose: false })) {
      lineNumber++;
      if (!line.trim()) continue;

      batch.push(parseFeedEventJson(line, `${filePath}:${lineNumber}`));
      eventsRead++;
      if (batch.length === batchSize) await flushBatch();
    }
    if (batch.length) await flushBatch();
  } finally {
    await file.close();
  }

  return { ...totals, eventsRead, duplicatesSkipped: eventsRead - totals.eventsInserted };
}
